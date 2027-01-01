"""Check raster coverage and UVs without requiring an external mesh or renderer."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-triangle.hpp"
#include <cassert>
#include <vector>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;

template<MeshRaster rule>
void check(bool reversed) {
  const Sampler image(6, 6);
  std::vector<std::uint8_t> pixels(6 * 6 * 4);
  std::array<int, 36> visits{};
  constexpr float offset = 1.f / 1024;
  constexpr float start = .5f + offset, stop = 4.5f + offset;
  const MeshVertex a{start, start, 0, 0}, b{stop, start, 1, 0};
  const MeshVertex c{stop, stop, 1, 1}, d{start, stop, 0, 1};
  constexpr bool snapped = rule != MeshRaster::ExactUV;
  const auto shade = [&](float u, float v, std::size_t index) {
    const int x = index / 4 % 6, y = index / 4 / 6;
    ++visits[index / 4];
    const float delta = snapped ? 0 : offset;
    assert(u == (x - delta) / 4);
    assert(v == (y - delta) / 4);
    return Color{255, 0, 0, 255};
  };
  // Two workers split a quad whose diagonal crosses pixel centers.
  for (int row : {0, 3}) {
    for (auto triangle : {std::array{a, b, c}, std::array{c, d, a}}) {
      if (reversed) std::swap(triangle[0], triangle[2]);
      auto [p, q, r] = triangle;
      if constexpr (snapped)
        rasterTriangle<rule>(image, pixels, p, q, r, shade, row, row + 3);
      else
        rasterTriangle(image, pixels, p, q, r, shade, row, row + 3);
    }
  }
  for (int y = 0; y < 6; ++y)
    for (int x = 0; x < 6; ++x) {
      const bool inX = snapped ? x < 4 : x > 0 && x <= 4;
      const bool inY = rule == MeshRaster::SnappedTopLeft ? y < 4 : y > 0 && y <= 4;
      assert(visits[y * 6 + x] == (inX && inY));
    }
}

int main() {
  for (bool reversed : {false, true}) {
    check<MeshRaster::ExactUV>(reversed);
    check<MeshRaster::SnappedBottomLeft>(reversed);
    check<MeshRaster::SnappedTopLeft>(reversed);
  }
}
"""


class TriangleTests(unittest.TestCase):
    def test_shared_edges_and_interpolated_coordinates(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "triangle"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
