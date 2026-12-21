"""Probe mirrored glow kernels with a one-pixel stripe, no media pack required."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "arc-light.hpp"
#include <cassert>

using namespace qcut::transitions;

int main() {
  ArcLight light;
  using Frame = std::vector<std::uint8_t>;
  const Sampler image(180, 12);
  Frame src(image.width * image.height * 4), dst(src.size());
  for (unsigned row = 0; row < image.height; ++row) {
    for (unsigned x = 0; x < image.width; ++x) {
      const float v = x == 3 ? 255 : 0;
      storeColor(src, 4 * (row * image.width + x), {v, v, v, 255});
    }
  }

  auto check = [&](int column, Color expected) {
    for (unsigned row = 0; row < image.height; ++row) {
      const auto pixel = readColor(dst, 4 * (row * image.width + column));
      for (int c = 0; c < 4; ++c) assert(std::abs(pixel[c] - expected[c]) <= 1);
    }
  };
  light.screen(image, src, dst, 0, true);
  check(0, {103, 80, 62, 255});
  check(1, {80, 62, 49, 255});
  check(21, {30, 35, 36, 255});
  check(33, {0, 2, 7, 255});
  check(179, {0, 0, 0, 255});
  const auto wide = dst;
  light.screen(image, src, dst, 0, false);
  check(0, {84, 94, 93, 255});
  check(7, {28, 36, 38, 255});
  check(11, {0, 0, 0, 255});

  const Sampler tiny(1, 1);
  const Frame below{12, 12, 12, 255};
  Frame single(4);
  light.screen(tiny, below, single, .05f, false);
  assert(single == below);
  // A single texel reflects onto itself. After thresholding its level is
  // round((47 - 12.75) / .95) = 36, below saturation for both screen gains.
  const Frame bright{47, 47, 47, 255};
  light.screen(tiny, bright, single, .05f, false);
  assert(single == Frame({134, 129, 124, 255}));
  light.screen(tiny, bright, single, .05f, true);
  assert(single == Frame({221, 205, 189, 255}));
  light.screen(image, src, dst, 0, true);
  assert(dst == wide);
}
"""


class ArcLightTests(unittest.TestCase):
    def test_chromatic_reflections_and_resize(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as folder:
            executable = Path(folder) / "edge"
            subprocess.run(
                [*compiler, "-std=c++20", "-Wall", "-Wextra", "-Werror", "-O2",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", executable],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([executable], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
