"""Raster depth of camera scenes, on synthetic sides whose picture follows from whole numbers."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "perspective.hpp"
#include <cassert>

using namespace qcut::transitions;
using namespace qcut::transitions::depth;
using Frame = std::vector<std::uint8_t>;
using Bytes = std::array<int, 4>;

constexpr int extent = Scene::extent, step = 256, half = step / 2;

// A side parallel to the window. Its corners lie on whole steps of 1/256 pixel. The upper edge can
// be shifted against the lower one, which slopes both ends of every row.
struct Side {
  int left, right, top, bottom, distance = 8, shift = 0;
  bool behind = false;

  // A pixel centered on the left end belongs to the side, one centered on the right end does not.
  bool covers(std::int64_t x, std::int64_t y) const {
    const std::int64_t height = bottom - top, lean = shift * (bottom - y);
    return y > top && y < bottom && (x - left) * height >= lean && (x - right) * height < lean;
  }
};

// Sides take turns in red, green and blue. Each lets four fifths of what is behind it through.
// Every layer is rounded to whole bytes. No sum ends on half a byte.
Bytes over(std::size_t side, Bytes behind) {
  Bytes color{0, 0, 0, 51};
  color[side % 3] = 50;
  for (int k = 0; k < 4; ++k) color[k] += (4 * behind[k] + 2) / 5;
  return color;
}

Bytes pixel(const Frame& square, int x, int y) {
  const auto p = square.begin() + 4 * (y * extent + x);
  return {p[0], p[1], p[2], p[3]};
}

Scene emptyScene(std::uint16_t limit) {
  Scene scene({0, 0, 10}, Composite::Premultiplied, 0, false, limit);
  scene.useSnappedFilteredMix();
  scene.useRasterDepth();
  return scene;
}

// The gain of a side carries its place in the draw order.
Frame drawTranslucent(const Scene& scene) {
  Frame square;
  scene.drawSquare(square, false, [](const Face& f, float, float) {
    const auto color = over(f.gain, {});
    return Color{float(color[0]), float(color[1]), float(color[2]), float(color[3])};
  });
  return square;
}

Frame draw(const std::vector<Side>& sides) {
  auto scene = emptyScene(sides.size());
  const Frame photo(4);
  for (std::size_t i = 0; i < sides.size(); ++i) {
    const auto& s = sides[i];
    constexpr int middle = extent * half;
    const double scale = s.distance * std::tan(53.1 * std::numbers::pi / 360) / middle;
    auto world = [&](double steps) { return float(steps * scale); };
    const Vec center{world((s.left + s.right + s.shift) / 2. - middle),
                     world(middle - (s.top + s.bottom) / 2.), 10.f - s.distance};
    const Vec across = X * world((s.right - s.left) / 2.);
    const Vec up{world(s.shift / 2.), world((s.bottom - s.top) / 2.), 0};
    scene.add(photo, center, across * (s.behind ? -1 : 1), up, 1, 0, i, true);
  }
  return drawTranslucent(scene);
}

// Paints the sides in draw order. A side passes the depth test if it is nearer than all before it.
Frame expected(const std::vector<Side>& sides) {
  Frame square;
  for (int y = half; y < extent * step; y += step)
    for (int x = half; x < extent * step; x += step) {
      Bytes color{};
      int nearest = 100;
      for (std::size_t i = 0; i < sides.size(); ++i) {
        if (sides[i].distance >= nearest || !sides[i].covers(x, y)) continue;
        nearest = sides[i].distance;
        color = over(i, color);
      }
      square.insert(square.end(), color.begin(), color.end());
    }
  return square;
}

// Three translucent sides over each other, in all six draw orders.
void translucentOrder() {
  std::array distances{6, 8, 12};
  std::vector<Side> sides;
  do {
    const int left = 32 * step * sides.size();
    for (int distance : distances)
      sides.push_back({left, left + 80 * step, 100 * step, 140 * step, distance});
  } while (std::next_permutation(distances.begin(), distances.end()));
  const auto square = draw(sides);
  // From near to far only the first side shows. From far to near all three do.
  assert((pixel(square, 40, 120) == Bytes{50, 0, 0, 51}));
  assert((pixel(square, 5 * 96 + 40, 120) == Bytes{32, 40, 50, 125}));
  assert(square == expected(sides));
}

// Runs of pixels that start and end around a depth block of 32 pixels and a tile of 64. Their ends
// lie on a pixel center or one step beside it. Every run is seen from the front and from behind.
void coveredRuns() {
  std::vector<Side> sides;
  for (int from : {31, 32, 33, 63, 64, 65})
    for (int to : {31, 32, 33, 63, 64, 65})
      for (int beside : {-1, 0, 1})
        for (bool behind : {false, true}) {
          if (from >= to) continue;
          const int top = 2 * step * sides.size(), offset = half + beside;
          sides.push_back({from * step + offset, to * step + offset, top, top + 2 * step, 8, 0, behind});
        }
  assert(draw(sides) == expected(sides));
}

// Both ends move by half a pixel per row, so they meet a pixel center in every other row.
void slopedEnds() {
  const std::vector<Side> sides{
      {20 * step + 64, 60 * step + 64, 0, 64 * step, 8, 32 * step},
      {52 * step + 192, 92 * step + 192, 100 * step, 164 * step, 8, -32 * step, true},
  };
  assert(draw(sides) == expected(sides));
}

// The rasteriser holds one depth for each block of 32 x 32 pixels. The second side leans away by a
// third of a float step of depth per block, so it can only sink behind the first between two
// blocks. Moved back by thirds of a step, it does so in the middle of a tile and between tiles.
void depthBlocks() {
  const auto flat = over(0, {}), both = over(1, flat);
  constexpr float depthStep = 0x1p-14f;
  for (bool down : {false, true}) {
    std::array<bool, 2> seen{};
    for (int third = 0; third < 4; ++third) {
      auto scene = emptyScene(2);
      const Frame photo(4);
      const Vec lean = Z * (6 * depthStep), back = Z * (-third * depthStep / 3);
      scene.add(photo, {}, X * 6, Y * 6, 1, 0, 0);
      scene.add(photo, back, down ? X * 6 : X * 6 - lean, down ? Y * 6 + lean : Y * 6, 1, 0, 1);
      const auto square = drawTranslucent(scene);
      auto at = [&](int i, int j) { return down ? pixel(square, j, i) : pixel(square, i, j); };
      int run = 0;
      while (run < extent && at(run, 0) == both) ++run;
      assert(run > 0 && run < extent && run % 32 == 0);
      for (int i = 0; i < extent; ++i)
        for (int j = 0; j < extent; ++j) assert(at(i, j) == (i < run ? both : flat));
      seen[run / 32 % 2] = true;
    }
    assert(seen[0] && seen[1]);
  }
}

int main() {
  translucentOrder();
  coveredRuns();
  slopedEnds();
  depthBlocks();
}
"""


class RasterDepthTests(unittest.TestCase):
    def test_translucent_order_covered_runs_and_depth_blocks(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "raster-depth-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
