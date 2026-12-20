"""Exercise the native-calibrated lens transforms with generated translucent gradients."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#import <Metal/Metal.h>
#include "lens-effect.hpp"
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
  auto verify = [&](LensEffect& effect, int index, Color mean, Color sample) {
    effect.render(left, right, out, index / 40.);
    for (unsigned k = 0; k < 4; ++k) {
      unsigned sum = 0;
      for (std::size_t i = k; i < out.size(); i += 4) sum += out[i];
      assert(std::abs(sum / double(width * height) - mean[k]) < .1);
      assert(std::abs(out[4 * (48 * width + 15) + k] - sample[k]) <= 2);
    }
  };
  LensEffect lens(width, height, "lens-pull"), glow(width, height, "vertical-glow");
  verify(lens, 4, {185.470f, 163.491f, 163.627f, 250.727f}, {176, 214, 210, 254});
  verify(lens, 12, {169.972f, 165.720f, 158.154f, 248.582f}, {253, 174, 181, 253});
  verify(lens, 13, {197.381f, 189.557f, 192.438f, 252.785f}, {255, 198, 180, 254});
  verify(lens, 22, {191.494f, 168.609f, 171.071f, 249.631f}, {103, 110, 182, 255});
  verify(glow, 17, {178.486f, 169.513f, 163.237f, 249.193f}, {255, 225, 208, 250});
  verify(glow, 20, {164.026f, 170.913f, 155.262f, 248.246f}, {164, 255, 103, 243});
  verify(glow, 21, {189.923f, 171.320f, 162.685f, 248.196f}, {255, 147, 161, 249});
  verify(glow, 30, {199.857f, 171.227f, 171.360f, 249.480f}, {250, 111, 178, 254});

  for (auto* effect : {&lens, &glow}) {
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
class LensEffectTests(unittest.TestCase):
    def test_native_cut_timing_distortion_and_glow(self):
        root = Path(__file__).resolve().parent
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "lens-effect"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                 "-I", root, root / "lens-effect-metal.mm", "-x", "objective-c++",
                 "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            result = subprocess.run([binary], timeout=90)
            if result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
