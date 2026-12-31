#pragma once
#include <numbers>

#include "camera-scatter-stream.hpp"
#include "camera-puzzle.hpp"
#include "box-projection.hpp"

namespace qcut::transitions::camera {

struct RisingTile {
  int col, row;
  Vec center;
  float size, blend;
};

inline auto risingTiles(double ms, std::uint32_t seed) {
  constexpr int count = 36;
  ScatterStream stream(seed);
  int order[count];
  const auto ring = [](int cell) {
    const int x = 2 * (cell % 6) - 5, y = 2 * (cell / 6) - 5;
    return x * x + y * y;
  };
  for (int i = 0; i < count; ++i) order[i] = i;
  std::stable_sort(order, order + count, [&](int i, int j) { return ring(i) < ring(j); });
  for (int first = 0; first < count;) {
    int end = first + 1;
    while (end < count && ring(order[end]) == ring(order[first])) ++end;
    stream.shuffle(order + first, end - first);
    first = end;
  }

  std::array<RisingTile, count> tiles;
  for (int i = 0; i < count; ++i) {
    constexpr int step = 25, duration = 500;
    const double delay = 50 + step * i;
    // Pending tweens run in descending delay order. A fall tied with this rise
    // was created earlier, so it counts toward the rise's warm-up rank.
    const int pendingFalls = count - std::max(0, i - duration / step);
    const int rank = count - 1 - i + pendingFalls;
    const double rise = 1 - std::cos(ranked(ms, delay, duration, rank) * std::numbers::pi * .5);
    const double fall = .5 - .5 * std::cos(phaseAt(ms, delay + duration, duration) * std::numbers::pi);
    const double lift = rise - fall;
    const float z = (stream.next() - .5) * 3 * lift;
    const double dx = (stream.next() - .5) * 2.4 * lift;
    const float size = 3 * float(1 + .1 * lift);
    const int x = order[i] % 6, y = order[i] / 6;
    tiles[order[i]] = {x, y, {float(3 * x - 7.5 + dx), 7.5f - 3 * y, z},
                       size, float(.5 * (rise + fall))};
  }

  // Preserve grid insertion order at equal depth, independent of animation order.
  std::stable_sort(tiles.begin(), tiles.end(), [](const auto& a, const auto& b) {
    return a.center.z < b.center.z;
  });
  return tiles;
}

inline auto tileRiseProjection(const RisingTile& tile) {
  const depth::BoxView view{{0, 0, 18.5f}};
  const float s = tile.size;
  // Apply the group's translation before the view matrix to retain depth rounding.
  return view.project(tile.center - Z, {X * s, Y * s, Z * s});
}

inline Scene tileRise(Pixels a, double ms, std::uint32_t seed = ScatterStream::defaultSeed) {
  Scene scene({0, 0, 19.5f}, Composite::Replace, 255, false, 216);
  scene.useSnappedFilteredMix();
  scene.useRasterDepth();
  for (const auto& tile : risingTiles(ms, seed)) {
    const float s = tile.size * .5f;
    const auto box = tileRiseProjection(tile);
    scene.box(a, tile.center, X * s, Y * s, Z * s, 1.f / 6, tile.col / 6.f, tile.blend,
              1.f / 6, tile.row / 6.f, &box.clip);
  }
  return scene;
}

#ifdef QCUT_METAL_BOX
inline auto tileRiseBoxes(double ms, std::uint32_t seed = ScatterStream::defaultSeed) {
  std::array<depth::BoxInstance, 36> boxes;
  int index = 0;
  for (const auto& tile : risingTiles(ms, seed)) {
    auto& box = boxes[index++];
    box = tileRiseProjection(tile);
    box.uv = {tile.col / 6.f, (5 - tile.row) / 6.f, 1.f / 6, 1.f / 6};
    box.amount = tile.blend;
  }
  return boxes;
}
#endif

}  // namespace qcut::transitions::camera
