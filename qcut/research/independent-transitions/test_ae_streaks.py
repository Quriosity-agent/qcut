"""Cross-frame composition and glow window boundaries."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "soft-memory.hpp"
#include "wave-slide.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void check(unsigned w, unsigned h) {
  Frame a(4 * w * h), b(a.size()), out(a.size());
  const Color red{180, 20, 0, 255}, blue{0, 20, 200, 255};
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, red);
    storeColor(b, i, blue);
  }
  SoftMemory glow(w, h);
  glow.render(a, b, out, .2);
  assert(readColor(out, 0) == Color({223, 35, 0, 255}));
  glow.render(a, b, out, .3);
  assert(out == a);
  glow.render(a, b, out, .72);
  assert(out == b);
  glow.render(a, b, out, .64);
  assert(out[2] > 200 && out[0] == 0);
  glow.render(a, b, out, .639);
  assert(out[0] > 180 && out[2] == 0);

  WaveSlide wave(w, h);
  wave.render(a, b, out, .5);
  assert(out == b);
  wave.render(a, b, out, .45);
  assert(out == a);
  wave.render(a, b, out, .5);
  const Frame held = out;
  assert(out[4 * w * (h / 2) + 2] > 165);
  assert(out[4 * (w * (h / 2 + 1) - 1)] == 180);
  wave.render(b, b, out, .5);
  assert(out == held);
  wave.render(a, b, out, .55);
  assert(out == b);
  wave.render(a, b, out, 0);
  assert(out == a);
  wave.render(a, b, out, .5);
  assert(out == b);

  const Sampler image(w, h);
  assert(ae::GaussianBlur(image, 200, true).size.width == w / 2);
  assert(ae::GaussianBlur(image, 201, true).size.width == w / 4);
  assert(ae::GaussianBlur(image, 501, true).size.width == w / 8);
}

// The last remap reads left of the layer here, at the first pixel center only. That takes a wide
// frame: 1280x720 never gets there. Outside the layer nothing is drawn, not its edge again.
void checkRemapEdge() {
  constexpr unsigned w = 1920, h = 1080;
  const Frame white(4 * w * h, 255);
  Frame out(white.size());
  WaveSlide(w, h).render(white, white, out, 22. / 48);
  for (std::size_t row = 0; row < out.size(); row += 4 * w) {
    assert(out[row + 3] == 0);
    assert(out[row + 7] == 255);
  }
}

// Scalar texture fetches independently check the packed address math and partial strips.
void checkStreak(unsigned w, unsigned h, float amount, bool vertical, bool glow) {
  const Sampler full(w, h), small = ae::GaussianBlur(full, amount, true).size;
  const auto& target = glow ? small : full;
  Frame input(small.width * small.height * 4), output(target.width * target.height * 4);
  for (std::size_t i = 0; i < input.size(); ++i) input[i] = (i * 47 + i / 5) % 256;
  ae::streakFilter(full, small, input, target, output, amount, vertical, glow);
  const float count = ae::GaussianBlur::directionalSamples(amount);
  const float extent = vertical ? small.height : small.width;
  const float scale = std::max(float(std::min(w, h)), .5f * std::max(w, h)) / (vertical ? h : w);
  const float radius = scale * amount / 1000 * extent;
  const float falloff = glow ? 3.125f : 4.5f * scale * scale;
  for (unsigned row = 0; row < target.height; ++row) {
    const float y = (row + .5f) / target.height * small.height;
    for (unsigned col = 0; col < target.width; ++col) {
      const float x = (col + .5f) / target.width * small.width;
      Color sum{};
      float total = 0;
      for (int i = -int(count); i <= int(count); ++i) {
        const float t = count ? i / count : 0;
        const float u = x + (vertical ? 0 : t * radius);
        const float v = y + (vertical ? t * radius : 0);
        if (u < 0 || u > small.width || v < 0 || v > small.height) continue;
        const float weight = std::exp(-falloff * t * t);
        const auto tap = rgba8::sampleBytesXY(small, input, u, v);
        total += weight;
        for (int k = 0; k < 4; ++k) sum[k] += tap[k] * weight;
      }
      const auto result = readColor(output, (row * target.width + col) * 4);
      for (int k = 0; k < 4; ++k) assert(std::abs(sum[k] / total - result[k]) < .501f);
    }
  }
}

int main() {
  for (bool vertical : {false, true}) {
    checkStreak(1, 1, 0, vertical, false);
    checkStreak(17, 29, 10, vertical, false);
    checkStreak(35, 37, 50, vertical, true);
    checkStreak(39, 17, 500, vertical, false);
  }
  check(160, 90);
  check(90, 160);
  checkRemapEdge();
}
"""

class AEStreakTests(unittest.TestCase):
    def test_held_layer_and_glow(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "streak-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
