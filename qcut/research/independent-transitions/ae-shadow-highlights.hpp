#pragma once

#include "ae-blend.hpp"
#include "ae-layers.hpp"

namespace qcut::transitions::ae {

inline void shadowHighlights(const Sampler& image, Pixels src, Output dst,
                             float shadows, float highlights, float weight) {
  const auto exponent = [](float t) {
    return 1 + t * (.503f + t * (.183f + t * (.147f + t * .067f)));
  };
  const auto grade = [](float x, float gamma) {
    return std::pow(x, gamma) + (gamma - 1) * x * x * (1 - x);
  };
  const float low = exponent(-shadows), high = exponent(highlights);
  std::array<float, 256> curve;
  for (std::size_t i = 0; i < curve.size(); ++i) {
    const float lifted = 1 - grade(1 - i / 255.f, high);
    curve[i] = std::nearbyint(255 * grade(lifted, low));
  }
  parallelPass(image, dst, [&](float, float, std::size_t i) {
    const auto color = readColor(src, i);
    auto adjusted = color;
    for (int c = 0; c < 3; ++c) adjusted[c] = curve[src[i + c]];
    // The transform's opacity was written to a separate RGBA8 surface.
    for (float& value : adjusted) value = std::nearbyint(value * weight);
    return normal(color, adjusted);
  });
}

}  // namespace qcut::transitions::ae
