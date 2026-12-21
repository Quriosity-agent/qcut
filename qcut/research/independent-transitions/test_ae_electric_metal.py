"""Exercise displaced highlights at the native luminance cutoff."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "ae-electric.hpp"
#include <Metal/Metal.h>
#include <cassert>

using namespace qcut::transitions;

int main() {
  if (!MTLCreateSystemDefaultDevice()) return 77;
  constexpr int width = 320, height = 180;
  std::vector<std::uint8_t> a(width * height * 4), b(a), out(a);
  for (int y = 0; y < height; ++y) {
    for (int x = 0; x < width; ++x) {
      const auto i = 4 * (y * width + x);
      const bool line = x % 36 == 0 || y % 36 == 0;
      storeColor(a, i, line ? Color{255, 183, 96, 255} : Color{114, 37, 50, 255});
      storeColor(b, i, {11, 50, 97, 255});
    }
  }
  ElectricCurrent current(width, height);
  auto check = [&](int frame, int x, int y, Color expected) {
    current.render(a, b, out, frame / 40.);
    const auto actual = readColor(out, 4 * (y * width + x));
    for (int c = 0; c < 4; ++c) assert(std::abs(actual[c] - expected[c]) <= 2);
  };

  // A single UNORM step can switch a pixel between background and full bloom.
  check(16, 134, 107, {73, 100, 128, 255});
  check(18, 71, 4, {253, 237, 215, 255});
  check(18, 193, 105, {111, 127, 139, 255});
  const auto replay = out;
  check(28, 87, 36, {254, 254, 254, 255});
  check(20, 47, 38, {243, 245, 247, 255});
  check(18, 194, 106, {95, 116, 133, 255});
  assert(out == replay);
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class ElectricMetalTests(unittest.TestCase):
    def test_native_highlight_selection_and_seek(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as work:
            binary = Path(work) / "electric"
            subprocess.run([
                *compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                "-I", ROOT, "-DQCUT_METAL_AE_GLOW", "-DQCUT_METAL_AE_ELECTRIC",
                "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                ROOT / "ae-electric-metal.mm", ROOT / "ae-glow-metal.mm",
                "-x", "objective-c++", "-", "-o", binary,
            ], input=PROBE, text=True, check=True, timeout=90)
            result = subprocess.run([binary], timeout=30)
            if result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
