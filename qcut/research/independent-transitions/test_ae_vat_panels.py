"""Screen-grid interpolation and repeat addressing of axial VAT panels."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#include "ae-vat-panels.hpp"
#ifdef QCUT_METAL_FXAA
#include "ae-metal.hpp"
#endif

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
#ifdef QCUT_METAL_FXAA
  if (!ae::supportsSharedTextures(MTLCreateSystemDefaultDevice())) return 77;
  Frame direct(a.size());
  const ae::VatPanel tie[] = {{true, -1, -1, 0, 1, 1}, {false, -1, -1, 0, 1, 1}};
  assert(!ae::metalVatPanels(image, a, b, direct, tie, 1));
  for (size_t i = 3; i < b.size(); i += 4) b[i] = 255;
  assert(ae::metalVatPanels(image, a, b, direct, tie, 1));
  const auto lit = readColor(direct, (7*19 + 9)*4);
  assert(lit[0] > 200 && lit[1] > 200 && lit[2] > 90 && lit[3] == 255);
#endif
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
        self.run_probe()

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_metal_material_depth_and_repeat(self):
        self.run_probe("-DQCUT_METAL_FXAA", "-fobjc-arc", "-framework", "Metal",
                       "-framework", "Foundation", Path(__file__).with_name("ae-fxaa-metal.mm"))

    def run_probe(self, *flags):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            write_pack(root)
            source = root / ("probe.mm" if flags else "probe.cpp")
            binary = source.with_suffix("")
            source.write_text(PROBE)
            compiler = shlex.split(os.environ.get("CXX") or "c++")
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-I", str(Path(__file__).resolve().parent),
                 *flags, str(source), "-lz", "-o", str(binary)],
                check=True, timeout=60,
            )
            env = dict(os.environ, QCUT_TRANSITION_MEDIA_ROOT=str(root))
            result = subprocess.run([str(binary)], timeout=20, env=env)
            if result.returncode == 77:
                self.skipTest("Shared Metal textures unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
