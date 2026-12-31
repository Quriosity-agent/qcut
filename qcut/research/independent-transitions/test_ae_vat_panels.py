"""Screen-grid interpolation and repeat addressing of axial VAT panels."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-vat-panels.hpp"

#include <cassert>
#include <vector>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

int main() {
  const Sampler image(19, 15);
  Frame a(19*15*4), b(a.size()), out(a.size()), pre;
  for (int y = 0; y < 15; ++y) {
    for (int x = 0; x < 19; ++x) {
      storeColor(a, (y*19+x)*4, {255.f*(x%2), 255.f*(y%2), 16.f*y, 255});
    }
  }
  ae::MediaArchive archive("ae-panel-test");
  ae::VatPanels panels;
  panels.read(archive);
  panels.draw(image, a, b, out, .5, pre);
  for (int y = 0; y < 15; ++y) {
    for (int x = 0; x < 19; ++x) {
      Color expected{};
      if (x >= 3 && x < 14 && y > 1 && y <= 13) {
        const float u = float(x-3)/11;
        const float v = y == 13 ? 0.f : float(y-1)/12;
        expected = rgba8::sampleBytesXY(image, a, u*19, v*15);
        for (auto& c : expected) c = rgba8::toByte(c/255);
      }
      assert(readColor(pre, (y*19+x)*4) == expected);
    }
  }
}
"""


def write_pack(root):
    def axis(coord, extent):
        return (2 * coord / extent - 1) * 2 * .49967168

    # These four positions collapse onto pixel centers after raster setup.
    left, right = axis(3.501, 19), axis(14.499, 19)
    bottom, top = -axis(13.499, 15), -axis(1.501, 15)
    face = f"0 {left} {bottom} 0 {right} {top}\n"
    occluded = "1 -1 -1 -5 1 1\n"
    collapsed = "1 1 1 -32 1.011 1.011\n"
    payload = "0 0\n180 4\n" + (face + occluded * 2 + collapsed) * 180
    header = f"QCUTAE1 ae-panel-test {'0'*32} {128+len(payload)}"
    (root / "ae-panel-test.qcae").write_bytes((header.ljust(127) + "\n" + payload).encode())


class VatPanelTests(unittest.TestCase):
    def test_aligned_coverage_repeat_and_interpolation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            write_pack(root)
            source = root / "probe.cpp"
            binary = source.with_suffix("")
            source.write_text(PROBE)
            compiler = shlex.split(os.environ.get("CXX") or "c++")
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-I", str(Path(__file__).resolve().parent),
                 str(source), "-lz", "-o", str(binary)],
                check=True, timeout=60,
            )
            env = dict(os.environ, QCUT_TRANSITION_MEDIA_ROOT=str(root))
            subprocess.run([str(binary)], check=True, timeout=20, env=env)


if __name__ == "__main__":
    unittest.main()
