"""Exercise the two tile grids and the bloom peak with generated translucent dots."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#import <Metal/Metal.h>
#include "bloom-tiles.hpp"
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
  BloomTiles effect(width, height);
  auto verify = [&](Color mean) {
    for (unsigned k = 0; k < 4; ++k) {
      unsigned sum = 0;
      for (std::size_t i = k; i < out.size(); i += 4) sum += out[i];
      assert(std::abs(sum / double(width * height) - mean[k]) < .1);
    }
  };
  Frame peak;
  for (unsigned index = 0; index <= 20; ++index) {
    effect.render(left, right, out, index / 20.);
    switch (index) {
      case 0: assert(out == left); break;
      case 1: verify({40.690f, 26.994f, 24.063f, 255}); break;
      case 6: verify({40.135f, 26.962f, 21.719f, 255}); break;
      case 7: verify({45, 27, 22, 255}); break;
      case 8:
        peak = out;
        verify({20.577f, 61.893f, 108.023f, 255});
        assert(std::abs(int(out[4 * (20 * width + 43) + 2]) - 104) <= 1);
        break;
      case 9: verify({15, 53, 94, 255}); break;
      case 11: verify({31.992f, 70.586f, 87.010f, 255}); break;
      case 15: verify({17.916f, 48.355f, 75.310f, 255}); break;
      case 20: assert(out == right); break;
    }
  }
  effect.render(left, right, out, .4);
  assert(out == peak);
  effect.render(left, right, out, .32);
  effect.render(left, right, out, .4);
  assert(out == peak);
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class BloomTilesTests(unittest.TestCase):
    def test_mosaic_cut_and_bloom(self):
        root = Path(__file__).resolve().parent
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "bloom-tiles"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                 "-I", root, root / "bloom-tiles-metal.mm", "-x", "objective-c++",
                 "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            result = subprocess.run([binary], timeout=90)
            if result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
