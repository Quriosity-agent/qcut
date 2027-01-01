"""CPU radial blur at texel centers on either side of a phase wrap."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-graph-motion.hpp"
#include <cassert>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;

void checkPhase(const Sampler& size, std::size_t x, std::size_t y) {
  const auto seed = RasterGrid(size).seed(x, y, false);
  assert(jitter(seed.u, seed.v) > .498f);
}

int main() {
  const Sampler size{256, 144};
  checkPhase(size, 240, 72);
  checkPhase({180, 320}, 91, 64);

  std::vector<uint8_t> source(4 * size.width * size.height), output(source.size());
  for (std::size_t y = size.height / 2; y < size.height; ++y) {
    for (std::size_t x = 228; x < size.width; ++x)
      source[4 * (y * size.width + x) + 3] = 255;
  }
  const MotionBlur radial{.zoomAmount = .25f};
  radial.draw(size, source, output);
  const auto edge = 4 * (72 * size.width + 240);
  assert(std::abs(output[edge + 3] - 117) <= 1);
  assert(output[edge - 8 * size.width + 3] == 0);
  radial.draw(size, source, output, MotionBlur::RadialTarget::Canvas);
  assert(std::abs(output[edge + 3] - 110) <= 1);
  assert(output[edge - 8 * size.width + 3] == 0);
}
"""


class RadialPhaseTests(unittest.TestCase):
    def test_texture_and_canvas_jitter(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as folder:
            binary = Path(folder) / "phase"
            subprocess.run([
                *compiler, "-std=c++20", "-O3", "-Wall", "-Wextra", "-Werror",
                "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary,
            ], input=PROBE, text=True, check=True, timeout=90)
            subprocess.run([binary], check=True, timeout=30)
