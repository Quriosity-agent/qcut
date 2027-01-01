"""Check diagonal FXAA traces in screen and fixed portrait coordinates."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "ae-fxaa.hpp"
#include "ae-optics.hpp"
#include "ae-metal.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

template<bool fixed>
void diagonal(int width, int height, int px, int py, Color expected, bool cross = false) {
  Sampler image(width, height);
  Frame src(width * height * 4);
  for (int y = 0; y < height; ++y) {
    for (int x = 0; x < width; ++x) {
      const bool line = cross ? ((x + y) % 23 < 9) != ((2 * x - y + 17 * height) % 17 < 8)
                              : (x - y + 12 * height) % 12 < 4;
      if (!line) continue;
      const int i = x + 2 * y, offset = 4 * (x + width * y);
      src[offset] = 3 * i;
      src[offset + 1] = 3 * x + 23;
      src[offset + 2] = 3 * y + 41;
      src[offset + 3] = 127 + i % 129;
    }
  }
  Frame direct(src.size()), routed(src.size());
  assert(ae::metalFxaa(image, src, direct, fixed ? 720 : 0, fixed ? 1280 : 0));
  if constexpr (fixed) ae::fxaa<720, 1280>(image, src, routed);
  else ae::fxaa(image, src, routed);
  assert(direct == routed);
  const auto actual = readColor(direct, 4 * (px + width * py));
  for (int c = 0; c < 4; ++c) assert(std::abs(actual[c] - expected[c]) <= 1);
}

void pincushion(int width, int height) {
  Sampler image(width, height);
  Frame src(4 * width * height), direct(src.size()), routed(src.size()), scratch;
  for (int y = 0; y < height; ++y) {
    for (int x = 0; x < width; ++x) {
      const int i = 4 * (x + y * width);
      src[i] = std::lround(255.f * x / (width - 1));
      src[i + 1] = std::lround(255.f * y / (height - 1));
      src[i + 2] = (x + 2 * y) % 13 < 3 ? 96 : 0;
      src[i + 3] = y < height / 2 ? 127 : 255;
    }
  }
  assert(!ae::metalPincushion(image, Pixels(src).subspan(1), direct, 0, 0));
  assert(!ae::metalPincushion(image, src, Output(direct).subspan(1), 0, 0));
  assert(!ae::metalPincushion(image, src, direct, NAN, 0));
  assert(!ae::metalPincushion(image, src, direct, 0, INFINITY));
  assert(ae::metalPincushion(image, src, direct, 0, 0));
  ae::radialLens(image, src, routed, 0, true, scratch);
  assert(direct == routed && routed != src);
  auto alias = src;
  assert(ae::metalPincushion(image, alias, alias, 0, 0) && alias == direct);
  assert(routed.front() <= 2 && routed[1] <= 2 && routed[3] == 127);
  assert(routed[routed.size() - 3] >= 253 && routed.back() == 255);
  ae::radialLens(image, src, routed, 90, true, scratch);
  assert(routed != direct && routed[0] > 10 && routed[1] > 10);
}

int main() {
  if (!ae::supportsSharedTextures(MTLCreateSystemDefaultDevice())) return 77;
  pincushion(257, 145);
  pincushion(145, 257);
  // These ties select different trace directions if the two grids share arithmetic.
  diagonal<false>(256, 144, 163, 90, {5, 20, 55, 212});
  diagonal<true>(960, 540, 590, 131, {132, 1, 93, 107});
  diagonal<false>(180, 320, 78, 174, {197, 1, 40, 129});
  diagonal<true>(1920, 1080, 257, 85, {114, 25, 40, 167}, true);
  for (int side : {1, 19}) {
    Sampler image(side, side);
    Frame src(4 * side * side, 83), out(src.size());
    ae::fxaa(image, src, out);
    assert(out == src);
    ae::fxaa<720, 1280>(image, src, out);
    assert(out == src);
  }
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class FxaaMetalTests(unittest.TestCase):
    def test_screen_and_fixed_grid_edge_directions(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as work:
            binary = Path(work) / "fxaa"
            subprocess.run([
                *compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                "-I", ROOT, "-DQCUT_METAL_FXAA", "-fobjc-arc",
                "-framework", "Metal", "-framework", "Foundation",
                ROOT / "ae-fxaa-metal.mm", "-x", "objective-c++", "-", "-o", binary,
            ], input=PROBE, text=True, check=True, timeout=90)
            result = subprocess.run([binary], timeout=30)
            if result.returncode == 77:
                self.skipTest("Shared Metal textures unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
