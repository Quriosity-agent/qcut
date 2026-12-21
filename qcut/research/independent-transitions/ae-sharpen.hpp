#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

inline void sharpenMatte(const Sampler& size, Output plate, Output work,
                         float radius, float strength, float quality = .2f) {
  const auto [small, large] = std::minmax(size.width, size.height);
  const float unit = std::max(float(small), large * .5f) / 1000;
  const float radiusInSamples = 30 * radius;
  const float taps = std::max(std::min(radiusInSamples, 2.f), radiusInSamples * quality);
  if (taps < 1 || taps > 30 || strength == 0) return;
  const float spacing = unit * (radiusInSamples / taps);
  std::array<float, 31> weight{};
  for (int j = 1; j <= taps; ++j) {
    const float d = j * 2.5f / taps;
    weight[j] = std::exp(-.5f * d * d);
  }
  const auto smooth = [&](Pixels src, float x, float y, std::size_t i, bool vertical) {
    auto sum = readColor(src, i);
    float total = 1;
    for (int j = 1; j <= taps; ++j) {
      for (float side : {-1.f, 1.f}) {
        const float offset = side * spacing * j;
        const float u = x + (vertical ? 0 : offset), v = y + (vertical ? offset : 0);
        if (u < 0 || u > size.width || v < 0 || v > size.height) continue;
        const auto value = size.sampleXY(src, std::nearbyint(u * 256) / 256,
                                        std::nearbyint(v * 256) / 256);
        for (int k = 0; k < 3; ++k) sum[k] += value[k] * weight[j];
        total += weight[j];
      }
    }
    for (int k = 0; k < 3; ++k) sum[k] /= total;
    return sum;
  };
  parallelPass(size, work, [&](float x, float y, std::size_t i) {
    return smooth(plate, x, y, i, false);
  });
  parallelPass(size, plate, [&](float x, float y, std::size_t i) {
    auto color = readColor(plate, i);
    const auto low = smooth(work, x, y, i, true);
    for (int k = 0; k < 3; ++k) color[k] += 10 * strength * (color[k] - low[k]);
    return color;
  });
}

}  // namespace qcut::transitions::ae
