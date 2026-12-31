"""Exercise the native-calibrated motion shutter and blur pulses against generated bars."""

import sys
import unittest
from optical_probe import run_optical_probe


PROBE = r"""
  constexpr unsigned width = 160, height = 90;
  Frame a(4 * width * height), b(a.size()), output(a.size());
  for (unsigned y = 0; y < height; ++y) {
    for (unsigned x = 0; x < width; ++x) {
      const auto i = 4 * (y * width + x);
      a[i] = (x / 12 + y / 7) % 2 ? 224 : 32;
      a[i + 1] = 100 + x % 64;
      a[i + 2] = 10 + 2 * y;
      a[i + 3] = 180 + y % 48;
      b[i] = 30 + y;
      b[i + 1] = 5 + (x * 3) % 180;
      b[i + 2] = x % 13 < 6 ? 26 : 204;
      b[i + 3] = 140 + x % 64;
    }
  }
  ShakeZoom effect(width, height);
  auto pixel = [&](unsigned x, unsigned y, Color expected) {
    for (unsigned k = 0; k < 4; ++k) {
      const auto value = output[4 * (y * width + x) + k];
      assert(std::abs(value - expected[k]) <= 2);
    }
  };
  auto verify = [&](int index, Color upper, Color edge, Color lower) {
    effect.render(a, b, output, index / 100.);
    pixel(65, 18, upper);
    pixel(5, 43, edge);
    pixel(112, 76, lower);
  };
  verify(15, {255,118,57,254}, {43,114,106,255}, {250,186,209,255});
  verify(28, {245,123,59,254}, {43,118,128,255}, {92,190,210,255});
  verify(41, {141,125,77,254}, {155,123,146,253}, {155,183,211,255});
  verify(43, {145,136,77,254}, {149,114,115,255}, {158,183,188,254});
  verify(45, {120,113,126,255}, {151,92,153,254}, {159,159,180,255});
  const Frame blend = output;
  verify(46, {97,53,204,255}, {146,72,132,255}, {152,218,108,255});
  verify(54, {95,47,254,255}, {139,32,62,255}, {148,223,255,255});
  verify(85, {123,55,52,255}, {111,51,57,255}, {152,216,255,255});
  effect.render(a, b, output, 1);
  assert(output == b);
  effect.render(a, b, output, 0);
  assert(output == a);
  effect.render(a, b, output, .45);
  assert(output == blend);

  // At the opacity midpoint, a float timeline picks the neighboring inverse-curve bucket.
  for (unsigned i = 0; i < width * height; ++i) {
    a[4 * i] = b[4 * i] = (i % 2) * 255;
    a[4 * i + 1] = 255;
    b[4 * i + 1] = 0;
    a[4 * i + 3] = b[4 * i + 3] = 255;
  }
  effect.render(a, b, output, 54. / 120.);
  for (unsigned i = 0; i < width * height; ++i) {
    assert(output[4 * i + 1] == 127);
    assert(output[4 * i + 3] == 255);
  }
  assert(std::abs(int(output[4 * 7]) - 122) <= 1);
  const Frame pulse = output;
  effect.render(a, b, output, 19. / 50.);
  effect.render(a, b, output, 45. / 100.);
  assert(output == pulse);
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class ShakeZoomTests(unittest.TestCase):
    def test_native_motion_shutter_and_blur(self):
        run_optical_probe(stem="shake-zoom", body=PROBE)


if __name__ == "__main__":
    unittest.main()
