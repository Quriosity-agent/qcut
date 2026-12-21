#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions::ae {

#ifdef QCUT_METAL_AE_MOTION
bool metalCenteredZoom(const Sampler& image, Pixels src, Output dst, float amount, float centerY);
#endif

inline void centeredZoom(const Sampler& image, Pixels src, Output dst, float amount,
                         float centerY) {
  if (amount == 0) {
    std::copy(src.begin(), src.end(), dst.begin());
    return;
  }
#ifdef QCUT_METAL_AE_MOTION
  if (metalCenteredZoom(image, src, dst, amount, centerY)) return;
#endif
  parallelPass(image, dst, [&](float x, float y, std::size_t index) {
    const float u = x / image.width, v = y / image.height;
    const float dx = (u - .5f) * amount * .5f;
    const float dy = (v - (1 - centerY)) * amount * .5f;
    const float samples = 50 + 270 * std::hypot(dx, dy);
    const float du = dx / samples, dv = dy / samples;
    auto sum = readColor(src, index);
    int count = 1;
    // Each half of the shutter stops independently at the source boundary.
    for (float direction : {-1.f, 1.f}) {
      for (int i = 1; i <= samples; ++i) {
        const float px = u + direction * i * du, py = v + direction * i * dv;
        if (px < 0 || px > 1 || py < 0 || py > 1) break;
        const auto c = image.sample(src, px, py);
        for (int k = 0; k < 4; ++k) sum[k] += c[k];
        ++count;
      }
    }
    for (auto& channel : sum) channel /= count;
    return sum;
  });
}

}  // namespace qcut::transitions::ae
