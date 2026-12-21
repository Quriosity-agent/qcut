#pragma once

#include "ae-layers.hpp"
#include "ae-shimmer.hpp"
#include "ae-spatial-path.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

#ifdef QCUT_METAL_AE_MOTION
bool metalMovingZoom(const Sampler& image, Pixels source, Output out, UV center, float amount);
bool metalRingPrism(const Sampler& image, Pixels source, Output out, float scale, float amount);
#endif

inline void movingZoom(const Sampler& image, Pixels source, Output out, UV center, float amount) {
#ifdef QCUT_METAL_AE_MOTION
  if (metalMovingZoom(image, source, out, center, amount)) return;
#endif
  parallelPass(image, out, [&](float x, float y, std::size_t index) {
    const float u = x / image.width, v = y / image.height;
    const float dx = (center.u - u) * amount, dy = (center.v - v) * amount;
    constexpr float quality = .401626f;
    const float distance = .1f + .9f * std::hypot(dx, dy);
    const float taps = std::min(128.f, 5.f + 800 * quality * distance);
    auto sum = readColor(source, index);
    for (int i = 1; i <= taps; ++i) {
      const UV uv{u + dx * (i / taps), v + dy * (i / taps)};
      const auto c = texture(image, source, uv);
      for (int k = 0; k < 4; ++k) sum[k] += c[k];
    }
    for (auto& c : sum) c /= 1 + std::floor(taps);
    return sum;
  });
}

inline void ringPrism(const Sampler& image, Pixels source, Output out, float scale, float amount) {
#ifdef QCUT_METAL_AE_MOTION
  if (metalRingPrism(image, source, out, scale, amount)) return;
#endif
  const float reduction = 1 / (1 + (scale - 1) * amount);
  parallelPass(image, out, [&](float x, float y, std::size_t) {
    const float u = x / image.width - .5f, v = y / image.height - .5f;
    const float n = std::max(6.f, 320 * (scale - 1) * std::sqrt(std::hypot(u, v)));
    const int count = int(std::lerp(2.f, n, .36f));
    Color sum{}, weights{};
    for (int i = 0; i <= count; ++i) {
      const float t = float(i) / count, z = std::lerp(reduction, 1.f, t);
      const auto sample = texture(image, source, {.5f + u * z, .5f + v * z});
      const Color tint{float(t < .333333f), std::min(1.f, t * 9),
                       std::clamp((t - .666666f) * 9, 0.f, 1.f), 1};
      for (int c = 0; c < 4; ++c) {
        sum[c] += sample[c] * tint[c];
        weights[c] += tint[c];
      }
    }
    for (int c = 0; c < 4; ++c) sum[c] /= weights[c];
    return sum;
  });
}

inline void ringWave(const Sampler& image, Pixels source, const Sampler& sequence,
                     Pixels mask, Output out, float amount) {
  const float w = image.width, h = image.height;
  const float scale = std::max(1.f, w / h);
  const float angle = w > h ? 10 * scale * radians : 0;
  const float c = std::cos(angle), s = std::sin(angle);
  const float stretch = w > h ? .8f * scale : 1;
  // Rotate the portrait plate at viewport resolution before the quarter-size blur.
  std::vector<std::uint8_t> field(source.size());
  parallelPass(image, field, [&](float x, float y, std::size_t) {
    const float dx = (x - w * .5f) / stretch, dy = (y - h * .5f) / scale;
    const UV uv{.5f + (dx * c + dy * s) / w, .5f + (dy * c - dx * s) / h};
    return uv.inside() ? texture(sequence, mask, uv) : Color{};
  });
  Shimmer::refract(image, source, field, {}, out, amount, image, 1.7f, 1);
}

}  // namespace qcut::transitions::ae
