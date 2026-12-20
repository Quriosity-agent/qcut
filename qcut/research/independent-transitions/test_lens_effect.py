"""Exercise the native-calibrated lens transforms with generated translucent gradients."""

import sys
import unittest
from optical_probe import run_optical_probe


PROBE = r"""
  LensEffect first(width, height, "lens-pull"), second(width, height, "vertical-glow");
  verify(first, 4, {185.470f, 163.491f, 163.627f, 250.727f}, {176, 214, 210, 254});
  verify(first, 12, {169.972f, 165.720f, 158.154f, 248.582f}, {253, 174, 181, 253});
  verify(first, 13, {197.381f, 189.557f, 192.438f, 252.785f}, {255, 198, 180, 254});
  verify(first, 22, {191.494f, 168.609f, 171.071f, 249.631f}, {103, 110, 182, 255});
  verify(second, 17, {178.486f, 169.513f, 163.237f, 249.193f}, {255, 225, 208, 250});
  verify(second, 20, {164.026f, 170.913f, 155.262f, 248.246f}, {164, 255, 103, 243});
  verify(second, 21, {189.923f, 171.320f, 162.685f, 248.196f}, {255, 147, 161, 249});
  verify(second, 30, {199.857f, 171.227f, 171.360f, 249.480f}, {250, 111, 178, 254});
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class LensEffectTests(unittest.TestCase):
    def test_native_cut_timing_distortion_and_glow(self):
        run_optical_probe(stem="lens-effect", body=PROBE, gradient=True)


if __name__ == "__main__":
    unittest.main()
