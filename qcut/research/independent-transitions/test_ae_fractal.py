"""Reference probes for the two-dimensional gradient field and its layer stacks."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "ae-compression.hpp"
#include "ae-electric.hpp"
#include "ae-ripple.hpp"
#include <cassert>
#include <limits>

using namespace qcut::transitions;

using Frame = std::vector<std::uint8_t>;

struct Fixture {
  static constexpr int width = 64, height = 48;
  Frame a, b, out;

  Fixture() : a(width * height * 4), b(a.size()), out(a.size()) {
    for (int y = 0; y < height; ++y) {
      for (int x = 0; x < width; ++x) {
        const auto offset = 4 * (x + y * width);
        storeColor(a, offset, Color{255.f * x / (width - 1), 255.f * y / (height - 1), 255, 255});
        b[offset + 3] = 255;
      }
    }
  }

  void pixel(int x, int y, Color expected) const {
    const auto actual = readColor(out, 4 * (y * width + x));
    for (int c = 0; c < 4; ++c) assert(std::abs(actual[c] - expected[c]) <= 1);
  }

  template<typename Effect>
  void seek(Effect& effect) {
    effect.render(a, b, out, .375);
    const Frame reference = out;
    effect.render(a, b, out, 1);
    assert(out == b);
    effect.render(a, b, out, 0);
    assert(out == a);
    effect.render(a, b, out, .25);
    assert(reference != out);
    effect.render(a, b, out, .375);
    assert(reference == out);
  }
};

int main() {
  Fixture f;
  RippleDissolve ripple(f.width, f.height);
  CompressionFold fold(f.width, f.height);
  f.seek(ripple);
  f.pixel(32, 24, {28, 33, 64, 191});
  ripple.render(f.a, f.b, f.out, .25);
  f.pixel(25, 24, {56, 74, 144, 208});
  f.pixel(38, 17, {85, 51, 144, 208});
  f.seek(fold);
  f.pixel(32, 24, {98, 99, 117, 202});
  f.pixel(30, 22, {0, 0, 0, 0});
  fold.render(f.a, f.b, f.out, .25);
  f.pixel(25, 24, {88, 130, 255, 255});
  f.pixel(38, 17, {158, 81, 255, 255});

  ElectricCurrent electric(f.width, f.height);
  f.seek(electric);
  f.pixel(32, 24, {183, 182, 255, 255});
  electric.render(f.a, f.b, f.out, .25);
  f.pixel(25, 24, {146, 167, 255, 255});
  electric.render(f.a, f.b, f.out, .75);
  f.pixel(5, 19, {52, 52, 42, 255});

  const Sampler plane(80, 45);
  Frame packed(80 * 45 * 4);
  const float evolution = 12 * ae::Easing{.64, .36, .999, 1}.sample(.375 * 1.166657 / 1.166667);
  ae::Turbulence noise{.08f, evolution, .4f, 1, false, 10};
  noise.displacement(plane, packed);
  // Decode the two native UNORM8 pairs before comparing near byte boundaries.
  auto displacement = [&](int x, int y, int axis, int high, int low) {
    const int i = 4 * (y * 80 + x) + 2 * axis;
    assert(std::abs((packed[i] - high) * 255 + packed[i + 1] - low) <= 6);
  };
  displacement(0, 0, 0, 126, 169);
  displacement(0, 0, 1, 121, 60);
  displacement(2, 1, 0, 143, 159);
  displacement(2, 1, 1, 114, 169);
  const auto whole = packed;
  noise.complexity = 9.5f;
  noise.displacement(plane, packed);
  assert(whole != packed);
  noise.complexity = std::numeric_limits<float>::quiet_NaN();
  try {
    noise.displacement(plane, packed);
    assert(false);
  } catch (const std::invalid_argument&) {}
}
"""


class FractalFieldTests(unittest.TestCase):
    def test_noise_and_composites(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as folder:
            binary = Path(folder) / "fractal"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", ROOT, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
