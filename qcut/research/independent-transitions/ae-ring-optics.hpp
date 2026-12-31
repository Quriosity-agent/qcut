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
    const float stepX = dx / taps, stepY = dy / taps;
    auto sum = readColor(source, index);
    for (int i = 1; i <= taps; ++i) {
      const auto c = rgba8::sampleBytesXY(image, source, (u + stepX * i) * image.width,
                                          (v + stepY * i) * image.height);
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
  const auto countAt = [scale](float u, float v) {
    const float n = std::max(6.f, 320 * (scale - 1) * std::sqrt(std::hypot(u, v)));
    return int(std::lerp(2.f, n, .36f));
  };
  struct Tap {
    float zoom;
    Color tint;
  };
  struct Kernel {
    std::vector<Tap> taps;
    Color weights{};
  };
  // All pixels on a given ring share the same zoom and color weights.
  const float reduction = 1 / (1 + (scale - 1) * amount);
  const int limit = countAt(.5f, .5f);
  std::vector<Kernel> rings(limit + 1);
  for (int count = countAt(0, 0); count <= limit; ++count) {
    // Of 3–98 taps (scale 1–2), only these Apple GPU reciprocals put
    // the exact one-third tap strictly inside the red band.
    float step = 1.f / count;
    if (count == 33 || count == 66) step = std::nextafter(step, 0.f);
    auto& ring = rings[count];
    ring.taps.reserve(count + 1);
    for (int i = 0; i <= count; ++i) {
      const float t = i * step;
      const Color tint{float(t < 1.f / 3.f), std::min(1.f, t * 9),
                       std::clamp((t - 2.f / 3.f) * 9, 0.f, 1.f), 1};
      ring.taps.push_back({std::lerp(reduction, 1.f, t), tint});
      for (int c = 0; c < 4; ++c) ring.weights[c] += tint[c];
    }
  }
  parallelPass(image, out, [&](float x, float y, std::size_t) {
    const float u = x / image.width - .5f, v = y / image.height - .5f;
    const auto& ring = rings[countAt(u, v)];
    Color sum{};
    for (const auto& [zoom, tint] : ring.taps) {
      const auto sample = rgba8::sampleBytesXY(image, source, (.5f + u * zoom) * image.width,
                                               (.5f + v * zoom) * image.height);
      for (int c = 0; c < 4; ++c) sum[c] += sample[c] * tint[c];
    }
    for (int c = 0; c < 4; ++c) sum[c] /= ring.weights[c];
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
    return uv.inside() ? samplePlate(sequence, mask, uv) : Color{};
  });
  Shimmer::refract<Shimmer::Height::Sequence>(image, source, field, {}, out, amount, image, 1.7f, 1);
}

}  // namespace qcut::transitions::ae
