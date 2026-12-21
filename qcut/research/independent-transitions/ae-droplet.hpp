#pragma once

#include "ae-wave.hpp"

namespace qcut::transitions::ae {

inline void aperture(const Sampler& image, Pixels source, Output out, float radius,
                     float convergence) {
  const float w = image.width, h = image.height;
  radius *= std::pow(1.6f, w / h - 1);
  if (radius <= 0) {
    std::fill(out.begin(), out.end(), 0);
    return;
  }
  // Radius and the soft edge are relative to the height even on portrait canvases.
  const float cutoff = radius * .007f;
  const float amount = 203.087493f * convergence / (radius * radius);
  parallelPass(image, out, [&](float x, float y, std::size_t) {
    const float dx = x - w / 2, dy = y - h / 2;
    const float distance2 = (dx * dx + dy * dy) / (h * h);
    const float t = std::clamp((cutoff + .001f - std::sqrt(distance2)) * 500, 0.f, 1.f);
    if (t == 0) return Color{};
    const float scale = 1 - amount * distance2;
    const UV uv{.5f + dx * scale / w, .5f + dy * scale / h};
    if (!uv.inside()) return Color{};
    auto c = texture(image, source, uv);
    for (float& channel : c) channel *= t * t * (3 - 2 * t);
    return c;
  });
}

inline void rippleMap(const Sampler& image, Pixels source, Pixels map, Output out, float depth) {
  parallelPass(image, out, [&](float x, float y, std::size_t index) {
    const auto p = readColor(map, index);
    // Apply the tritone curve directly to premultiplied grayscale, rounding before displacement.
    constexpr float mid = 157.f / 255;
    const float value =
        std::nearbyint(p[0] <= p[3] / 2 ? p[0] * (2 * mid) : p[3] - 2 * (1 - mid) * (p[3] - p[0]));
    return displace(image, source, {value, value, 0, 255}, x, y, -depth, depth);
  });
}

}  // namespace qcut::transitions::ae
