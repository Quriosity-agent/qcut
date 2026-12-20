"""Exercise the native-calibrated off-axis spin with generated translucent gradients."""

import sys
import unittest
from optical_probe import run_optical_probe


PROBE = r"""
  PivotShake first(width, height, "pivot-shake"), second(width, height, "pivot-shake-ii");
  verify(first, 4, {185.636f, 170.560f, 168.694f, 254.783f}, {179, 253, 205, 255});
  verify(first, 16, {192.082f, 170.555f, 171.942f, 254.552f}, {187, 160, 217, 255});
  verify(first, 20, {189.958f, 169.437f, 176.402f, 251.374f}, {87, 106, 201, 255});
  verify(first, 24, {197.994f, 173.459f, 168.899f, 250.111f}, {143, 129, 182, 255});
  verify(second, 4, {190.561f, 160.657f, 169.193f, 254.814f}, {199, 172, 255, 255});
  verify(second, 16, {181.531f, 168.575f, 162.831f, 254.548f}, {190, 193, 139, 255});
  verify(second, 20, {188.809f, 173.460f, 165.353f, 251.674f}, {210, 236, 147, 252});
  verify(second, 24, {198.400f, 163.807f, 178.118f, 250.430f}, {104, 137, 210, 250});
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class PivotShakeTests(unittest.TestCase):
    def test_native_pivot_motion_and_blend(self):
        run_optical_probe(stem="pivot-shake", body=PROBE, gradient=True)


if __name__ == "__main__":
    unittest.main()
