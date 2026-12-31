"""Radial wipe ownership at cardinal angles and diagonal ties."""

from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#include "geometry.hpp"
#include <cassert>

using namespace qcut::transitions;

int main() {
  for (const auto width : {256, 180}) {
    const int height = width == 256 ? 144 : 320;
    const Sampler grid(width, height);
    Geometry scan(width, height, "radial-scan");
    std::vector<std::uint8_t> a(width * height * 4, 7), b(a.size(), 201), out(a.size());
    scan.render(a, b, out, 0);
    assert(out == a);
    scan.render(a, b, out, 1);
    assert(out == b);
    const std::array horizontal{2585, 9216, 15811, 18432, 20996, 27648, 34236};
    const std::array vertical{10334, 14400, 18423, 28800, 39163, 43200, 47205};
    for (int i : {3, 7, 2, 5, 4, 6, 1, 3}) {
#ifdef QCUT_METAL_RADIAL
      if (!renderScanMetal(grid, a, b, out, i / 8.f)) return 77;
#endif
      scan.render(a, b, out, i / 8.);
      int covered = 0;
      for (std::size_t j = 0; j < out.size(); j += 4) {
        assert(out[j] == 7 || out[j] == 201);
        assert(out[j] == out[j + 3]);
        covered += out[j] == 201;
      }
      const int expected = (width == 256 ? horizontal : vertical)[i - 1];
#ifdef QCUT_METAL_RADIAL
      assert(covered == expected);
#else
      if (i % 2 == 0) assert(covered == expected);
      else assert(std::abs(covered - expected) <= std::min(width, height) / 2);
#endif
    }
  }
#ifndef QCUT_METAL_RADIAL
  Geometry center(1, 1, "radial-scan");
  std::array<std::uint8_t, 4> a{90, 10, 40, 3}, b{40, 10, 90, 9}, out{};
  center.render(a, b, out, .75);
  assert(out == a);
#endif
}
"""


class RadialScanTests(unittest.TestCase):
    def run_probe(self, metal):
        root = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as tmp:
            binary = Path(tmp) / "scan"
            flags = ["-DQCUT_METAL_RADIAL", "-fobjc-arc", "-framework", "Metal",
                     "-framework", "Foundation", root / "radial-metal.mm"] if metal else []
            subprocess.run(["c++", "-std=c++20", "-O3", "-Wall", "-Wextra", "-Werror",
                            "-I", root, *flags, "-x", "c++", "-", "-o", binary],
                           input=PROBE, text=True, check=True)
            result = subprocess.run([binary])
            if result.returncode == 77:
                self.skipTest("No Metal shared textures")
            result.check_returncode()

    def test_scanline_coverage(self):
        self.run_probe(False)

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_native_diagonal_coverage(self):
        self.run_probe(True)
