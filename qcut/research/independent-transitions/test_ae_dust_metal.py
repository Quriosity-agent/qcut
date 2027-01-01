"""Check the packed displacement field and the instanced dust rasterizer."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent
PROBE = r"""
#include "ae-dust.hpp"
#include "ae-metal.hpp"
#include <cassert>
#include <cmath>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;
using Frame = std::vector<std::uint8_t>;

void checkSprites(const Sampler& image, Pixels field) {
  const auto size = image.width * image.height * 4;
  Frame source(size, 255), mask(size, 128), draw(size), routed(size);
  for (std::size_t y = 0; y < image.height; ++y) {
    for (std::size_t x = 0; x < image.width; ++x) {
      auto i = 4 * (x + y * image.width);
      source[i] = x;
      source[i + 1] = y;
      source[i + 2] = 13;
    }
  }
  const int columns = 270 * image.width / std::min(image.width, image.height);
  const int rows = 270 * image.height / std::min(image.width, image.height);
  auto drawAt = [&](float t) {
    assert(metalDustSprites(image, source, mask, field, draw, t, columns, rows));
    Dust::draw(image, source, mask, routed, t);
    assert(routed == draw);
  };
  drawAt(0);
  assert(draw == source);
  drawAt(.5f);
  assert(draw != source && draw != Frame(size));
  const Frame middle = draw;
  drawAt(1);
  assert(draw == Frame(size));
  drawAt(.5f);
  assert(draw == middle);
  std::fill(source.begin(), source.end(), 0);
  drawAt(.5f);
  assert(draw == Frame(size));
  assert(!metalDustSprites(image, source, mask, field.first(4), draw, .5f, columns, rows));
  assert(!metalDustSprites(image, source, mask, field, draw, .5f, columns, 0));
}

void checkLumaCutoff() {
  const Sampler pixel(1, 1);
  Frame field(256 * 256 * 4, 128), white(4, 255), mask{51, 51, 51, 255}, out(4);
  auto red = [&](float progress) {
    assert(metalDustSprites(pixel, white, mask, field, out, progress, 1, 1));
    return out.front();
  };
  // For luma 0.2 the 1% opacity cutoff occurs at smoothstep(x) = 0.01^4.
  const double x = .5 - std::sin(std::asin(1 - 2e-8) / 3);
  const float cutoff = float((.2 + .3 * (1 - x)) / 1.3);
  assert(red(std::nextafter(cutoff, 0.f)) == 3);
  assert(red(cutoff) == 0);
  assert(red(std::nextafter(cutoff, 1.f)) == 0);
}

int main() {
  if (!supportsSharedTextures(MTLCreateSystemDefaultDevice())) return 77;
  constexpr int side = Dust::Noise::side;
  Frame shortBuffer(side * side * 4 - 1);
  assert(!metalDustField(shortBuffer));

  Frame direct(side * side * 4);
  assert(metalDustField(direct));
  const Dust::Noise routed;
  assert(routed.data == direct);
  checkSprites(Sampler(128, 72), direct);
  checkSprites(Sampler(72, 128), direct);
  checkLumaCutoff();

  // Packed (n, 255) and (n + 1, 0) decode to the same displacement
  // at a texel center, yet give different filtered values along a moving edge.
  const auto carry = [&](int x, int y, int axis, int high, int low) {
    const int i = 4 * (y * side + x) + 2 * axis;
    assert(direct[i] == high && direct[i + 1] == low);
  };
  carry(4, 156, 1, 116, 0);
  carry(247, 249, 0, 116, 255);

  Frame cpu(direct.size());
  Turbulence{1, 0, 1, 1, false, 8}.displacement(routed.plane, cpu, Dust::gradient, true);
  for (std::size_t i = 0; i < direct.size(); i += 2) {
    const int delta = (direct[i] - cpu[i]) * 255 + direct[i + 1] - cpu[i + 1];
    assert(std::abs(delta) <= 1);
  }
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class DustMetalTests(unittest.TestCase):
    def test_noise_carries_and_cpu_decode(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as work:
            binary = Path(work) / "dust-metal"
            subprocess.run([
                *compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                "-I", ROOT, "-DQCUT_METAL_PARTICLES", "-fobjc-arc",
                "-framework", "Metal", "-framework", "Foundation",
                ROOT / "particle-metal.mm", "-fno-access-control",
                "-x", "objective-c++", "-", "-o", binary,
            ], input=PROBE, text=True, check=True, timeout=90)
            result = subprocess.run([binary], timeout=30)
            if result.returncode == 77:
                self.skipTest("Shared Metal textures unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
