"""Validate folded video against a two-plane texture across magnifications."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-layers.hpp"
#include <cassert>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;

int main() {
  const Sampler folded{3, 2}, atlas{6, 2};
  const std::array<uint8_t, 24> pixels = {
      0, 4, 80, 255, 20, 90, 140, 91, 32, 40, 244, 252,
      208, 52, 4, 255, 5, 32, 13, 127, 80, 22, 24, 12};
  std::array<uint8_t, 48> unpacked{};
  for (int i = 0; i < 6; ++i) {
    const int j = (i / 3) * 6 + i % 3;
    std::fill_n(&unpacked[j * 4], 4, pixels[i * 4 + 3]);
    std::copy_n(&pixels[i * 4], 4, &unpacked[(j + 3) * 4]);
  }
  for (int width : {2, 3, 4, 6, 17, 32}) {
    for (int col = 0; col < width; ++col) {
      const float u = (col + .5f) / width;
      for (float v : {0.f, .25f, .375f, .5f, .75f, 1.f}) {
        auto ref = samplePlate(atlas, unpacked, {.5f + .5f * u, v});
        ref[3] = samplePlate(atlas, unpacked, {.5f * u, v})[0];
        assert(samplePackedEdge(folded, pixels, {u, v}) == ref);
        if (width <= 3) assert(samplePlate(folded, pixels, {u, v}) == ref);
      }
    }
  }
  const auto clamped = samplePlate(folded, pixels, {1.f/12, .25f});
  const auto joined = samplePackedEdge(folded, pixels, {1.f/12, .25f});
  assert(clamped[0] == 0 && joined[0] == 63 && joined[3] == 255);
}
"""


class PackedVideoTests(unittest.TestCase):
    def test_upsampling_preserves_interior_atlas_neighbors(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "packed-edge"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
