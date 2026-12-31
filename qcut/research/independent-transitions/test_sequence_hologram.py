"""Synthetic color cube and unsegmented frame tests for holographic projection."""

import unittest

from cpp_probe import run_cpp_probe
from test_ae_media import A, B, MediaFixture, np


class HologramSpectrumTests(unittest.TestCase):
    def test_centered_scan_phase_resolution_and_seek(self):
        run_cpp_probe(r"""
#include "hologram-spectrum.hpp"
#include <cassert>
using namespace qcut::transitions;

int main() {
  std::vector<std::uint8_t> scan;
  constexpr float phase = float(25 * (1.5 + 1.03 / 30));
  const Sampler wide(256, 144), tall(180, 320);
  hologram::spectrum(wide, phase, scan);
  assert(scan.size() == 256 * 144);
  // These scalar samples straddle the center-rotation and hash rounding boundaries.
  assert(scan[127 * 256 + 166] == 121 && scan[127 * 256 + 169] == 122);
  assert(scan[102 * 256 + 41] == 115);
  const auto before = scan;
  hologram::spectrum(wide, phase + 1, scan);
  assert(scan != before);
  hologram::spectrum(tall, float(25 * (1.5 + 2.03 / 30)), scan);
  assert(scan.size() == 180 * 320);
  assert(scan[18 * 180 + 54] == 123 && scan[8 * 180 + 176] == 142);
  hologram::spectrum(Sampler(1, 1), 0, scan);
  assert(scan.size() == 1);
  hologram::spectrum(wide, phase, scan);
  assert(scan == before);
}
""")


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class HologramTests(MediaFixture):
    def plate(self, size=512):
        from PIL import Image
        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="hologram", frames=1)
        folder = self.resource.parent / "image"
        folder.mkdir()
        Image.new("RGBA", (size, size), (0, 0, 0, 255)).save(folder / "filter.png")
        self.build()

    def test_full_frame_flash_and_recovery(self):
        self.plate()
        for w, h in ((16, 9), (9, 16)):
            with self.subTest(size=(w, h)):
                left = np.full((h, w, 4), A, np.uint8)
                right = np.full_like(left, B)
                frames = self.render_frames(left, right, preset="seq-unit", n=11)
                np.testing.assert_array_equal(frames[9], right)
                self.assertTrue(np.all(frames[4, ..., 1] > B[1]))
                self.assertTrue(np.all(frames[2, ..., 0] > frames[2, ..., 2]))
                self.assertTrue(np.all(frames[8, ..., 2] > frames[8, ..., 0]))
                self.assertTrue(np.all(frames[..., 3] == 255))

    def test_reject_incomplete_cube(self):
        self.plate(size=511)
        self.probe_failure("seq-unit")
