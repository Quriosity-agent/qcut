"""Exercise the native-calibrated bokeh window with generated translucent dots."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#import <Metal/Metal.h>
#include "bokeh.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

int main() {
  @autoreleasepool {
    if (!MTLCreateSystemDefaultDevice()) return 77;
  }
  constexpr unsigned width = 128, height = 72;
  Frame left(4 * width * height), right(left.size()), out(left.size());
  for (unsigned y = 0; y < height; ++y) {
    for (unsigned x = 0; x < width; ++x) {
      const auto i = 4 * (y * width + x);
      storeColor(left, i, x % 36 < 6 && y % 19 < 4 ? Color{228,177,220,245} : Color{28,12,4,192});
      storeColor(right, i, x % 29 < 5 && y % 14 < 3 ? Color{128,215,162,217} : Color{3,25,47,142});
    }
  }
  Bokeh effect(width, height);
  auto verify = [&](Color mean) {
    for (unsigned k = 0; k < 4; ++k) {
      unsigned sum = 0;
      for (std::size_t i = k; i < out.size(); i += 4) sum += out[i];
      assert(std::abs(sum / double(width * height) - mean[k]) < .1);
    }
  };
  Frame first;
  for (unsigned index = 0; index <= 20; ++index) {
    effect.render(left, right, out, index / 20.);
    switch (index) {
      case 0: assert(out == left); break;
      case 1: first = out; verify({42.727f, 28.884f, 26.193f, 253.170f}); break;
      case 2: verify({43.255f, 29.181f, 26.690f, 255}); break;
      case 9: verify({44.942f, 42.067f, 47.079f, 254.085f}); break;
      case 10:
        verify({38.684f, 51.049f, 60.504f, 253.170f});
        assert(std::abs(int(out[4 * (20 * width + 43) + 2]) - 123) <= 2);
        break;
      case 11: verify({30.595f, 56.739f, 70.490f, 253.170f}); break;
      case 15: verify({21.152f, 57.433f, 78.976f, 252.255f}); break;
      case 20: assert(out == right); break;
    }
  }
  effect.render(left, right, out, .05);
  assert(out == first);
  effect.render(left, right, out, 0);
  effect.render(left, right, out, .05);
  assert(out == first);
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class BokehTests(unittest.TestCase):
    def test_highlights_history_and_reset(self):
        root = Path(__file__).resolve().parent
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "bokeh"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                 "-I", root, root / "bokeh-metal.mm", "-x", "objective-c++",
                 "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            result = subprocess.run([binary], timeout=90)
            if result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
