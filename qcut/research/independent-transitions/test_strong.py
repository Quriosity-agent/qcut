"""Strong rays: which displaced pixels leave the picture.

The expected border is computed here from the shader's formula in single precision, without the
header's helpers. The picture is a dark constant, so the glow adds alpha but no colour, and at
these early times the zoom moves less than half a pixel: green tells inside from outside.
"""
import os
import shlex
import subprocess
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent

SOURCE = r"""
#include "strong-rays.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>

using Frame = std::vector<std::uint8_t>;

namespace expected {

float fract(float x) { return x - std::floor(x); }
float mix(float a, float b, float t) { return std::fma(t, b, std::fma(-t, a, a)); }

// The exporter's key frames: ten bisection steps, a tie moves the upper bound.
double curve(double a, double b, double s) {
  return 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
}
double ease(double x, std::array<double, 4> k) {
  double lo = 0, hi = 1;
  for (int i = 0; i < 10; ++i) {
    const double mid = (lo + hi) / 2;
    (curve(k[0], k[2], mid) < x ? lo : hi) = mid;
  }
  return curve(k[1], k[3], (lo + hi) / 2);
}

float cell(int i, int j, float variant, float tick, int axis, float phase) {
  const float f = std::fma(variant, .8031f, 34.532f) + tick * 2;
  const float c[] = {fract(f * i), fract(f * j)};
  const float d = std::fma(c[1], c[0] + 15.434f, c[0] * (c[1] + 15.434f));
  return fract(std::fma(c[axis] + (d + (c[1 - axis] + d + .523f)), c[axis] + d, phase));
}

float corner(int i, int j, float variant, float time, float dx, float dy) {
  const float x = fract(1324.518f * i), y = fract(1324.518f * j);
  const float d = std::fma(y, x + 22.541f, x * (y + 22.541f));
  const float phase = fract(((x + d) + (y + d)) * (y + d));
  const float a = time * .25f + phase, b = time * 2 + phase, m = std::floor(a), n = std::floor(b);
  const float angle = 6.28318f * mix(cell(i, j, variant, m, 0, phase),
                                     1 + cell(i, j, variant, m + 1, 0, phase), a - m);
  const float r = .75f + .25f * mix(cell(i, j, variant, n, 1, phase),
                                    cell(i, j, variant, n + 1, 1, phase), b - n);
  const float gx = r * std::cos(angle), gy = r * std::sin(angle);
  return std::fma(gy, dy, gx * dx);
}

// One axis of octave k: rotation about .5 in aspect-corrected units, scale, picture extent.
float lattice(float uv, int k, float aspect, float scale, float extent) {
  float p = std::fma(uv, 1.f / 3, -10.f);
  for (int i = 1; i <= k; ++i) {
    const float turned = std::fma(p, aspect, -.5f), back = turned + .5f;
    if (i == k) return back * (scale * extent);
    p = back * scale;
  }
  return p * extent;
}

struct Border {
  int w, h, pw, ph;
  Frame map;

  Border(int width, int height, float time)
      : w(width), h(height), pw(std::max(1, w / 4)), ph(std::max(1, h / 4)), map(pw * ph * 4) {
    const float side = std::min(pw, ph), aspect = float(ph) / pw, scale = 100.f * (1.f / 56);
    for (int row = 0; row < ph; ++row)
      for (int column = 0; column < pw; ++column)
        for (int axis = 0; axis < 2; ++axis) {
          float sum = 0, total = 0;
          for (int k = 0; k < 5; ++k) {
            const float x = lattice((column + .5f) / pw, k, 1, scale, 720.f * pw / side * .01f);
            const float y = lattice((ph - row - .5f) / ph, k, aspect, 1 / aspect * scale,
                                    720.f * ph / side * .01f);
            const int i = std::floor(x), j = std::floor(y);
            const float u = x - i, v = y - j, variant = axis ? 10.71f : 3.11f;
            const auto at = [&](int a, int b) {
              return corner(i + a, j + b, variant, time, u - a, v - b);
            };
            const float su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
            const float gain = std::pow(.6f, float(k));
            sum = std::fma(gain, mix(mix(at(0, 0), at(1, 0), su), mix(at(0, 1), at(1, 1), su), sv),
                           sum);
            total += gain;
          }
          const float value = std::fma(sum / total, .5f, .5f) * 255;
          auto* texel = &map[4 * (row * pw + column) + 2 * axis];
          texel[0] = std::uint8_t(std::floor(value));
          texel[1] = std::uint8_t(std::floor(255. * fract(value) + .5));
        }
  }

  // Bilinear lookup: 1/256 texel, result in 1/16 byte, both with ties up.
  float fetch(int x, int y, int channel) const {
    const int px = std::floor((x + .5) * pw * 256 / w + .5) - 128;
    const int py = std::floor((y + .5) * ph * 256 / h + .5) - 128;
    const int fx = px & 255, fy = py & 255;
    const auto texel = [&](int i, int j) {
      return int(map[4 * (std::clamp(j, 0, ph - 1) * pw + std::clamp(i, 0, pw - 1)) + channel]);
    };
    const int i = px >> 8, j = py >> 8;
    const int sum = (256 - fy) * ((256 - fx) * texel(i, j) + fx * texel(i + 1, j)) +
                    fy * ((256 - fx) * texel(i, j + 1) + fx * texel(i + 1, j + 1));
    return ((sum + 2048) >> 12) / 4080.f;
  }

  // The picture covers [0, 1): a pixel that lands exactly on the far border is outside.
  bool inside(int x, int y, float reach) const {
    const float right = fetch(x, y, 0) + fetch(x, y, 1) / 255 - .5f;
    const float up = fetch(x, y, 2) + fetch(x, y, 3) / 255 - .5f;
    const float u = std::fma(reach, right, x + .5f), v = std::fma(-reach, up, y + .5f);
    return u >= 0 && u < w && v >= 0 && v < h;
  }
};

}  // namespace expected

Frame constant(int w, int h, std::array<int, 4> color) {
  Frame frame(w * h * 4);
  for (std::size_t i = 0; i < frame.size(); ++i) frame[i] = std::uint8_t(color[i % 4]);
  return frame;
}

int border(int w, int h, double p, bool print) {
  const auto a = constant(w, h, {0, 140, 0, 255}), b = constant(w, h, {0, 0, 0, 255});
  Frame out(a.size());
  qcut::transitions::StrongRays(w, h).render(a, b, out, p);
  const double t = 2 * p;
  const float size = float(.5 * expected::ease((t - .2) / (.5 - .2), {.8, .00384, .2, .99616}));
  const float time = float(4 * expected::ease((t - .2) / (1.5 - .2),
                                              {.8, .002311111, .833333333, .833333333}));
  const expected::Border map(w, h, time);
  int wrong = 0;
  for (int y = 0; y < h; ++y)
    for (int x = 0; x < w; ++x) {
      const bool inside = map.inside(x, y, size * 3 * std::min(w, h));
      const int green = out[4 * (y * w + x) + 1];
      if ((green > 70) == inside) continue;
      ++wrong;
      if (print)
        std::printf("%dx%d p=%.9g pixel (%d,%d): green %d, expected %s the picture\n", w, h, p, x,
                    y, green, inside ? "inside" : "outside");
    }
  return wrong;
}

int main() {
  // Moments at which a displaced pixel lands within a few float steps of the picture's border.
  int wrong = 0;
  wrong += border(45, 80, .187657143, true);
  wrong += border(54, 96, .174414286, true);
  wrong += border(54, 96, .183542857, true);
  wrong += border(72, 128, .168114286, true);
  wrong += border(128, 72, .1835, true);
  return wrong != 0;
}
"""


class StrongRaysTest(unittest.TestCase):
    def test_displaced_pixels_leave_at_the_border(self):
        compiler = shlex.split(os.environ.get("CXX", "c++"))
        with tempfile.TemporaryDirectory() as folder:
            binary = str(Path(folder) / "strong")
            build = subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror", "-I", str(HERE),
                 "-x", "c++", "-", "-o", binary],
                input=SOURCE, text=True, capture_output=True, cwd=folder)
            self.assertEqual(build.returncode, 0, build.stderr)
            run = subprocess.run([binary], text=True, capture_output=True, timeout=30)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)


if __name__ == "__main__":
    unittest.main()
