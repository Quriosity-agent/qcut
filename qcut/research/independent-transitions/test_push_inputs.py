"""The horizontal pushes and AEInputs give the bytes of a scalar composite written out here."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "ae-inputs.hpp"
#include "axis-motion.hpp"
#include "move-left.hpp"
#include <cassert>
#include <random>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

// The GPU draws a frame of its own, refuses after writing to the output, or refuses at once.
enum { draws, soils, refuses };
static int gpu = refuses;
#ifdef QCUT_METAL_RADIAL
static bool pass(Output out) {
  if (gpu != refuses) std::fill(out.begin(), out.end(), 17);
  return gpu == draws;
}
bool qcut::transitions::renderMoveLeftMetal(const Sampler&, Pixels, Pixels, Output out, float) {
  return pass(out);
}
bool qcut::transitions::renderMoveRightMetal(const Sampler&, Pixels, Pixels, Output out, float) {
  return pass(out);
}
#endif

// One byte over another, rounded and clamped. Like the rest of the reference, this shares no code
// with AEInputs. Otherwise a mistake there would change both sides of a comparison.
int byteOver(int front, int back, int alpha) {
  return std::min(255, front + (back * (255 - alpha) + 127) / 255);
}

struct Expected {
  Frame a, b, backing;
  bool opaque = true;
};

// The bridge draws A over A, then B over that. Each input is drawn over the resulting backing.
Expected expectedInputs(Pixels a, Pixels b) {
  Expected e{Frame(a.size()), Frame(a.size()), Frame(a.size())};
  for (std::size_t i = 0; i < a.size(); ++i) {
    const int x = a[i], y = b[i], alphaA = a[i | 3], alphaB = b[i | 3];
    const int backing = byteOver(y, byteOver(x, x, alphaA), alphaB);
    e.a[i] = byteOver(x, backing, alphaA);
    e.b[i] = byteOver(y, backing, alphaB);
    e.backing[i] = backing;
    e.opaque &= alphaA == 255 && alphaB == 255;
  }
  return e;
}

void checkInputs(AEInputs& inputs, const Frame& a, const Frame& b) {
  const Expected expected = expectedInputs(a, b);
  assert((AEInputs::opaque(a) && AEInputs::opaque(b)) == expected.opaque);
  Pixels overA = a, overB = b;
  const bool kept = inputs.prepare(overA, overB);
  assert(kept == expected.opaque);
  assert(!kept || (overA.data() == a.data() && overB.data() == b.data()));
  assert(std::equal(overA.begin(), overA.end(), expected.a.begin(), expected.a.end()));
  assert(std::equal(overB.begin(), overB.end(), expected.b.begin(), expected.b.end()));
  Frame apart(a.size(), 17), inA = a, inB = b;
  AEInputs::drawBacking(a, b, apart);
  assert(apart == expected.backing);
  AEInputs::drawBacking(inA, b, inA);
  assert(inA == expected.backing);
  AEInputs::drawBacking(a, inB, inB);
  assert(inB == expected.backing);
}

// Both pushes, drawn from the scalar composite. This pins the CPU's bytes. It does not claim that
// the native pass gives a column centered on the seam to the same image.
Frame before(Pixels a, Pixels b, int w, int h, double t, bool left) {
  if (t == 0 || t == 1) return t == 0 ? Frame(a.begin(), a.end()) : Frame(b.begin(), b.end());
  const Expected composite = expectedInputs(a, b);
  a = composite.a;
  b = composite.b;
  Frame out(a.size(), 255);
  const auto copy = [&](Pixels image, int x, int texel) {
    for (int y = 0; y < h; ++y)
      std::copy_n(&image[4 * (y * w + texel)], 3, &out[4 * (y * w + x)]);
  };
  if (left) {
    const double s = std::min(t, 1 - t);
    const double eased = 16 * s * s * s * s * s;
    const double shift = w * (t < .5 ? eased : 1 - eased);
    for (int x = 0; x < w; ++x) {
      const bool incoming = x + shift + .5 >= w;
      const Pixels image = incoming ? b : a;
      const double at = std::clamp(x + shift - (incoming ? w : 0), 0., w - 1.);
      const int texel = at, next = std::min(texel + 1, w - 1);
      const auto weight = std::uint32_t(std::lround((at - texel) * 65536));
      for (int y = 0; y < h; ++y)
        for (int c = 0; c < 3; ++c)
          out[4 * (y * w + x) + c] = (image[4 * (y * w + texel) + c] * (65536 - weight) +
                                      image[4 * (y * w + next) + c] * weight + 32768) / 65536;
    }
    const double x = w - shift - .5;
    if (x < 0 || x != std::floor(x)) return out;
    const float u = (int(x) + .5f) / w + float(shift / w);
    if (u <= 1) copy(a, x, u < 1 ? w - 1 : 0);
    return out;
  }
  const Sampler frame(w, h);
  const float seam = quinticProgress(timeProgress(t));
  for (int y = 0; y < h; ++y) {
    for (int x = 0; x < w; ++x) {
      const float u = (x + .5f) / w, v = (y + .5f) / h;
      const bool incoming = u < seam;
      const float shift = (incoming ? 1.f : 0.f) - seam;
      Color color = frame.sample(incoming ? b : a, u + shift, v);
      color[3] = 255;
      storeColor(out, 4 * (y * w + x), color);
    }
  }
  const int x = seam * w;
  if (x < w && (x + .5f) / w == seam) copy(a, x, 0);
  return out;
}

int main() {
  std::mt19937 noise(1);
  const auto image = [&](int w, int h, int kind) {
    Frame f(4 * w * h);
    for (std::size_t i = 0; i < f.size(); ++i) {
      const int value = noise() % 256, extremes[] = {0, 1, 254, 255};
      const int alphas[] = {255, value, extremes[value % 4], 0, value % 32};
      f[i] = i % 4 == 3 ? alphas[kind] : kind == 4 ? 255 - value % 8 : value;
    }
    return f;
  };
  // Sizes grow and shrink again. One object draws every kind of input, in any order of times.
  AEInputs inputs;
  for (const auto& [w, h] : {std::pair{1, 1}, {3, 2}, {17, 9}, {33, 6}, {1, 40}, {256, 144},
                             {641, 1}, {31, 31}, {16, 3}, {2, 1}}) {
    MoveLeft left(w, h);
    AxisMotion right(w, h, "move-right");
    for (int frame = 0; frame < 150; ++frame) {
      const Frame a = image(w, h, noise() % 5), b = image(w, h, noise() % 5);
      checkInputs(inputs, a, b);
      for (const bool leftward : {true, false}) {
        double t = noise() % 25 / 24.;
        if (frame % 2) {  // The seam runs through the center of a column.
          const double center = (noise() % w + .5) / w, moved = leftward ? 1 - center : center;
          t = moved <= .5 ? std::pow(moved / 16, .2) : 1 - std::pow((1 - moved) / 16, .2);
        }
        gpu = noise() % 3;
        Frame out(a.size(), std::uint8_t(noise()));
        leftward ? left.render(a, b, out, t) : right.render(a, b, out, t);
#ifdef QCUT_METAL_RADIAL
        if (gpu == draws && t != 0 && t != 1) {
          assert(out == Frame(a.size(), 17));
          continue;
        }
#endif
        assert(out == before(a, b, w, h, t, leftward));
      }
    }
  }
  // Black over B: every color of B times every alpha of A, all in view just after the start.
  Frame a(4 * 256 * 256), b = image(256, 256, 1), out(a);
  for (int i = 0; i < 256 * 256; ++i) {
    a[4 * i + 3] = i % 256;
    std::fill_n(&b[4 * i], 3, i / 256);
  }
  gpu = refuses;
  MoveLeft(256, 256).render(a, b, out, 1e-6);
  assert(out == before(a, b, 256, 256, 1e-6, true));
  AxisMotion(256, 256, "move-right").render(a, b, out, 1e-6);
  assert(out == before(a, b, 256, 256, 1e-6, false));
  // The same for AEInputs, then black over an opaque A: every color of A times every alpha of B.
  checkInputs(inputs, a, b);
  for (int i = 0; i < 256 * 256; ++i) b[4 * i + 3] = 255;
  checkInputs(inputs, b, a);
  // Every pair of alphas, with colors of any brightness and with nearly white ones that saturate.
  for (const int kindA : {1, 4}) {
    for (const int kindB : {1, 4}) {
      a = image(256, 256, kindA);
      b = image(256, 256, kindB);
      for (int i = 0; i < 256 * 256; ++i) {
        a[4 * i + 3] = i % 256;
        b[4 * i + 3] = i / 256;
      }
      checkInputs(inputs, a, b);
    }
  }
  // Opaque and empty inputs stay where they are. A single translucent pixel ends that for both.
  const Frame solid = image(67, 1, 0), other = image(67, 1, 0);
  checkInputs(inputs, solid, other);
  checkInputs(inputs, {}, {});
  for (std::size_t i = 3; i < solid.size(); i += 4) {
    Frame glass = solid;
    glass[i] = 254;
    checkInputs(inputs, glass, other);
    checkInputs(inputs, other, glass);
  }
}
"""


class CompositedInputTests(unittest.TestCase):
    def probe(self, *flags):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as work:
            binary = Path(work) / "push"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror", "-I", ROOT,
                 *flags, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=30)

    def test_cpu_only(self):
        self.probe()

    def test_gpu_that_draws_and_refuses_in_turn(self):
        self.probe("-DQCUT_METAL_RADIAL")


if __name__ == "__main__":
    unittest.main()
