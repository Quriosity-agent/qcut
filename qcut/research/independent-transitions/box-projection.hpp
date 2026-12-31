#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include "perspective.hpp"

namespace qcut::transitions::depth {

struct BoxInstance {
  // Column-major, matching the float4x4 layout in Metal.
  std::array<std::array<float, 4>, 4> clip{};
  std::array<float, 4> uv{0, 0, 1, 1};
  float amount = 1;
  float dispersion = 0, grain = 0, rotateFloorTriangle = 0;
};
static_assert(sizeof(BoxInstance) == 96);

template <std::size_t Count>
void sortBackToFront(std::array<BoxInstance, Count>& boxes) {
  // Equal depths keep creation order across the entire scene, before batching.
  std::stable_sort(boxes.begin(), boxes.end(), [](const auto& a, const auto& b) {
    return a.clip[3][3] > b.clip[3][3];
  });
}

struct Axes {
  Vec x = X, y = Y, z = Z;
};

struct BoxView {
  Vec eye;
  Axes axes{};

  static float dot(Vec a, Vec b) {
    return std::fma(a.z, b.z, std::fma(a.x, b.x, a.y * b.y));
  }

  BoxInstance project(Vec position, Axes model) const {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
    // Form view * model before perspective. Rounding at the other grouping
    // can reverse a depth comparison at the edge of a thin box.
    constexpr float nearPlane = .1f, farPlane = 10000.f;
    constexpr float depthScale = (farPlane + nearPlane) / (farPlane - nearPlane);
    constexpr float depthOffset = -2 * nearPlane * farPlane / (farPlane - nearPlane);
    constexpr float half = 53.1f / 360 * pi;
    const float focal = std::cos(half) / std::sin(half);
    const Vec offset{dot(axes.x, eye), dot(axes.y, eye), dot(axes.z, eye)};
    const auto column = [&](Vec v, float w) {
      const auto component = [&](Vec row, float origin) {
        return (row.x * v.x + row.y * v.y + row.z * v.z) - w * origin;
      };
      const float depth = -component(axes.z, offset.z);
      return std::array{component(axes.x, offset.x) * focal, component(axes.y, offset.y) * focal,
                        depth * depthScale + w * depthOffset, depth};
    };
    BoxInstance box;
    box.clip = {column(model.x, 0), column(model.y, 0), column(model.z, 0), column(position, 1)};
    return box;
  }
};

}  // namespace qcut::transitions::depth
