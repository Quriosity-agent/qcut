#pragma once

#include <array>
#include <cmath>
#include <cstdint>

namespace qcut::transitions::depth {

using ClipMatrix = std::array<std::array<float, 4>, 4>;

struct ScreenPoint {
  std::int64_t x, y;
  bool operator==(const ScreenPoint&) const = default;
};

struct ClipFace {
  const ClipMatrix* matrix = nullptr;
  unsigned side = 4;

  // Face-local texture corners in boxVertex order. Add the translation first
  // so that all six faces round a shared corner to the same clip coordinates.
  std::array<float, 4> corner(int i) const {
    const float u = i == 1 || i == 2 ? .5f : -.5f, v = i >= 2 ? -.5f : .5f;
    const std::array<float, 3> faces[] = {
        {.5f, v, -u}, {-.5f, v, u}, {u, -.5f, v}, {u, .5f, -v}, {u, v, .5f}, {-u, v, -.5f}};
    const auto& [x, y, z] = faces[side];
    const auto& m = *matrix;
    auto result = m[3];
    for (int k = 0; k < 4; ++k)
      result[k] = ((result[k] + m[0][k] * x) + m[1][k] * y) + m[2][k] * z;
    return result;
  }

  // The viewport is inverted during the final resolve. Snap first, then mirror the pixel grid.
  bool project(int i, int extent, ScreenPoint& vertex, double& weight, float& depth) const {
    const auto [x, y, z, w] = corner(i);
    if (!(w >= .1f && std::abs(x) <= w * 1024 && std::abs(y) <= w * 1024)) return false;
    const float inv = 1 / w;
    weight = 1. / w;
    depth = (z + w) * .5f * inv;
    const auto snap = [&](float v) { return std::llrint((1 + v * inv) * (extent * 128)); };
    vertex = {snap(x), extent * 256 - snap(y)};
    return true;
  }
};

}  // namespace qcut::transitions::depth
