"""Exercise glow in isolation with synthetic opaque and transparent inputs."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "ae-deep-glow.hpp"
#include <cassert>
#include <limits>
#ifdef QCUT_METAL_AE_GLOW
#import <Metal/Metal.h>
#endif

using namespace qcut::transitions;
using ae::DeepGlow;

#ifdef QCUT_METAL_AE_GLOW
constexpr auto backend = DeepGlow::Backend::Metal;
#else
constexpr auto backend = DeepGlow::Backend::CPU;
#endif

std::vector<std::uint8_t> render(DeepGlow& glow, Sampler image, float exposure, float quality,
                                 float threshold = .64f, float radius = 288) {
  const auto [w, h] = image;
  std::vector<std::uint8_t> src(w * h * 4), out(src.size());
  for (std::size_t y = 0; y < h; ++y) {
    for (std::size_t x = 0; x < w; ++x) {
      const bool inside = x >= w / 3 && x < 2 * w / 3 && y >= h / 4 && y < 3 * h / 4;
      storeColor(src, 4 * (y * w + x), inside ? Color{180, 102, 240, 255} : Color{0, 0, 0, 255});
    }
  }
  assert(glow.apply(image, src, out, 0) == DeepGlow::Backend::Bypass);
  assert(src == out);
  assert(glow.apply(image, src, out, exposure, quality, threshold, radius) == backend);
  assert(glow.apply(image, src, src, exposure, quality, threshold, radius) == backend);
  assert(src == out);
  for (std::size_t i = 3; i < out.size(); i += 4) assert(out[i] == 255);

  auto pixel = [&](std::size_t x, std::size_t y, std::array<int, 3> expected) {
    for (int c = 0; c < 3; ++c)
      assert(std::abs(int(out[4 * (y * w + x) + c]) - expected[c]) <= 1);
  };
  // Reference samples from the same synthetic rectangle with only glow active.
  if (threshold == 0) {
    pixel(0, h / 2, {11, 5, 14});
    pixel(w / 3 - 1, h / 2, {18, 7, 24});
    pixel(w / 2, h / 2, {186, 107, 242});
    pixel(w / 2, h / 4 - 1, {18, 7, 24});
  } else if (quality == 1) {
    pixel(0, h / 2, {43, 2, 50});
    pixel(w / 3 - 1, h / 2, {126, 6, 151});
    pixel(w / 2, h / 2, {228, 107, 251});
    pixel(w / 2, h / 4 - 1, {126, 7, 150});
  } else {
    pixel(0, h / 2, {13, 1, 16});
    pixel(w / 3 - 1, h / 2, {23, 1, 30});
    pixel(w / 2, h / 2, {189, 103, 242});
    pixel(w / 2, h / 4 - 1, {24, 1, 31});
  }
  return out;
}

int main() {
#ifdef QCUT_METAL_AE_GLOW
  if (!MTLCreateSystemDefaultDevice()) return 77;
#endif
  DeepGlow glow;
  auto first = render(glow, {128, 96}, .8f, 1);
  render(glow, {128, 96}, .4f, 1, 0, 500);
  render(glow, {97, 75}, .42f, .80421091f);
  std::array<std::uint8_t, 4> clear{};
  assert(glow.apply({1, 1}, clear, clear, .8f) == backend);
  for (auto v : clear) assert(v == 0);
  assert(render(glow, {128, 96}, .8f, 1) == first);

  auto invalid = [&](Pixels src, float exposure, float quality, float threshold = 0, float radius = 500) {
    try {
      glow.apply({1, 1}, src, clear, exposure, quality, threshold, radius);
    } catch (const std::invalid_argument&) {
      return;
    }
    assert(false);
  };
  invalid({}, 0, 1);
  invalid(clear, std::numeric_limits<float>::quiet_NaN(), 1);
  invalid(clear, .8f, 0);
  invalid(clear, .4f, 1, -1);
  invalid(clear, .4f, 1, 0, std::numeric_limits<float>::infinity());
}
"""


class DeepGlowTests(unittest.TestCase):
    def run_probe(self, *, metal=False):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        args = ["-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror", "-I", ROOT]
        if metal:
            args.extend(["-DQCUT_METAL_AE_GLOW", "-fobjc-arc", "-framework", "Metal",
                         "-framework", "Foundation", ROOT / "ae-glow-metal.mm"])
        with tempfile.TemporaryDirectory() as folder:
            binary = Path(folder) / "glow"
            mode = "objective-c++" if metal else "c++"
            subprocess.run([*compiler, *args, "-x", mode, "-", "-o", binary],
                           input=PROBE, text=True, check=True, timeout=90)
            result = subprocess.run([binary], timeout=30)
            if metal and result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()

    def test_cpu(self):
        self.run_probe()

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_metal_without_cpu_fallback(self):
        self.run_probe(metal=True)


if __name__ == "__main__":
    unittest.main()
