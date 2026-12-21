#pragma once

#include "ae-layers.hpp"
#include "ae-triangle.hpp"

namespace qcut::transitions::ae {

inline void fisheye(const Sampler& image, Pixels src, Output out, float amount) {
  constexpr int columns = 101, rows = 51;
  const float gain = std::clamp(amount, -1.f, 1.f) * (amount > 0 ? .9f : .75f);
  std::array<std::array<MeshVertex, columns + 1>, rows + 1> grid;
  for (int j = 0; j <= rows; ++j) {
    const float v = float(j) / rows - .5f;
    const float weight = gain * std::cos(3.14159265f * v);
    for (int i = 0; i <= columns; ++i) {
      const float u = float(i) / columns - .5f;
      const float scale = 1 + weight * std::cos(3.14159265f * u);
      grid[j][i] = {(.5f + scale * u) * image.width, (.5f + scale * v) * image.height,
                    .5f + .9998f * u, .5f + .9998f * v};
    }
  }

  const auto sample = [&](float u, float v) { return image.sample(src, u, v); };
  parallelRows<32768>(image, [&](int begin, int end) {
    for (int j = 1; j <= rows; ++j) {
      const auto& top = grid[j - 1];
      const auto& bottom = grid[j];
      for (int i = 1; i <= columns; ++i) {
        rasterTriangle(image, out, top[i - 1], top[i], bottom[i - 1], sample, begin, end);
        rasterTriangle(image, out, top[i], bottom[i], bottom[i - 1], sample, begin, end);
      }
    }
  });
}

}  // namespace qcut::transitions::ae
