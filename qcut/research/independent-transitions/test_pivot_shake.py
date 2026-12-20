"""Exercise the native-calibrated off-axis spin with generated translucent gradients."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#import <Metal/Metal.h>
#include "pivot-shake.hpp"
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
      left[i] = (x + 3 * y) % 256;
      left[i + 1] = (7 * x + y) % 256;
      left[i + 2] = (13 * y + 15) % 256;
      left[i + 3] = 96 + (x + y) % 160;
      right[i] = (5 * y + x) % 256;
      right[i + 1] = (5 * x + 17) % 256;
      right[i + 2] = (x + y * 3) % 256;
      right[i + 3] = 64 + (x + 3 * y) % 192;
    }
  }
  auto verify = [&](PivotShake& effect, int index, Color mean, Color sample) {
    effect.render(left, right, out, index / 40.);
    for (unsigned k = 0; k < 4; ++k) {
      unsigned sum = 0;
      for (std::size_t i = k; i < out.size(); i += 4) sum += out[i];
      assert(std::abs(sum / double(width * height) - mean[k]) < .1);
      assert(std::abs(out[4 * (48 * width + 15) + k] - sample[k]) <= 2);
    }
  };
  PivotShake first(width, height, "pivot-shake"), second(width, height, "pivot-shake-ii");
  verify(first, 4, {185.636f, 170.560f, 168.694f, 254.783f}, {179, 253, 205, 255});
  verify(first, 16, {192.082f, 170.555f, 171.942f, 254.552f}, {187, 160, 217, 255});
  verify(first, 20, {189.958f, 169.437f, 176.402f, 251.374f}, {87, 106, 201, 255});
  verify(first, 24, {197.994f, 173.459f, 168.899f, 250.111f}, {143, 129, 182, 255});
  verify(second, 4, {190.561f, 160.657f, 169.193f, 254.814f}, {199, 172, 255, 255});
  verify(second, 16, {181.531f, 168.575f, 162.831f, 254.548f}, {190, 193, 139, 255});
  verify(second, 20, {188.809f, 173.460f, 165.353f, 251.674f}, {210, 236, 147, 252});
  verify(second, 24, {198.400f, 163.807f, 178.118f, 250.430f}, {104, 137, 210, 250});

  for (auto* effect : {&first, &second}) {
    effect->render(left, right, out, .3);
    Frame saved = out;
    effect->render(left, right, out, .8);
    effect->render(left, right, out, .3);
    assert(saved == out);
    effect->render(left, right, out, 1);
    assert(out == right);
    effect->render(left, right, out, 0);
    assert(out == left);
  }
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class PivotShakeTests(unittest.TestCase):
    def test_native_pivot_motion_and_blend(self):
        root = Path(__file__).resolve().parent
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "pivot-shake"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                 "-I", root, root / "pivot-shake-metal.mm", "-x", "objective-c++",
                 "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            result = subprocess.run([binary], timeout=90)
            if result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
