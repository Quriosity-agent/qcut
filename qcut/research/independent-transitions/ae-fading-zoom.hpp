#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions::ae {

#ifdef QCUT_METAL_AE_MOTION
bool metalFadingZoom(const Sampler& image, Pixels input, Output output, float amount, float falloff);
#endif

inline void fadingZoom(const Sampler& image, Pixels input, Output output, float amount,
                       float decay) {
  if (amount <= 0) {
    std::copy(input.begin(), input.end(), output.begin());
    return;
  }
  const float falloff = 50 * std::log(decay);
#ifdef QCUT_METAL_AE_MOTION
  if (metalFadingZoom(image, input, output, amount, falloff)) return;
#endif
  parallelPass(image, output, [&](float x, float y, std::size_t i) {
    const float dx = (.5f - x / image.width) * amount;
    const float dy = (.5f - y / image.height) * amount;
    const float count = 50.f + 270.f * std::hypot(dx, dy);
    const float step = std::exp(falloff / count);
    const float du = dx / count, dv = dy / count;
    auto sum = readColor(input, i);
    float total = 1, weight = 1;
    for (int j = 1; j <= count; ++j) {
      weight *= step;
      total += weight;
      auto color = image.sample(input, x / image.width + du * j, y / image.height + dv * j);
      for (int c = 0; c < 4; ++c) sum[c] += weight * color[c];
    }
    for (auto& v : sum) v /= total;
    return sum;
  });
}

}  // namespace qcut::transitions::ae
