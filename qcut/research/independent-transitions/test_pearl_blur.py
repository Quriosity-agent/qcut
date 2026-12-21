"""Highlight threshold, disk support, input alpha and blend phase."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "pearl-blur.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void checkPackedSampling(int width, int height) {
  Sampler image(width, height);
  Frame pixels(4 * width * height);
  for (std::size_t i = 0; i < pixels.size(); ++i) pixels[i] = (i * 137 + 67) % 256;
  for (int y = -1; y <= height; ++y) {
    for (int x = -1; x <= width; ++x) {
      for (int step = 0; step <= 256; ++step) {
        const float u = x + .5f + step / 256.f;
        const float v = y + .5f + (step * 113 % 256) / 256.f;
        const auto scalar = image.sampleXY(pixels, u, v);
        const auto packed = rgba::sampleXY(pixels, width, height, u, v);
        for (int c = 0; c < 4; ++c) assert(packed[c] == scalar[c]);
      }
    }
  }
}

int main() {
  checkPackedSampling(1, 1);
  checkPackedSampling(7, 5);
  constexpr unsigned n = 65, pitch = n * 4, mid = (n / 2 * n + n / 2) * 4;
  PearlBlur blur(n, n);
  Frame a(n * pitch), b(a.size()), out(a.size());
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180, 20, 0, 255});
    storeColor(b, i, {0, 20, 200, 255});
  }
  blur.render(a, b, out, .5);
  assert(readColor(out, mid) == Color({90, 20, 100, 255}));
  blur.render(a, b, out, .3);
  assert(out == a);
  blur.render(a, b, out, .7);
  assert(out == b);
  for (std::size_t i = 0; i < a.size(); i += 4) storeColor(a, i, {0, 0, 0, 255});
  storeColor(a, mid, {255, 255, 255, 255});
  blur.render(a, a, out, .5);
  assert(out[mid] == 9 && out[mid + 16 * 4] == 9);
  assert(out[mid + pitch * 16 + 16 * 4] == 0);
  Frame clear(a.size());
  blur.render(clear, clear, out, .5);
  assert(out == clear);
  blur.render(a, b, out, 0);
  assert(out == a);
  blur.render(a, b, out, 1);
  assert(out == b);
}
"""

class PearlBlurTests(unittest.TestCase):
    def test_highlights_and_disk(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "pearl-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
