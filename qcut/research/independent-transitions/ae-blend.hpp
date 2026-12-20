#pragma once

#include "sampling.hpp"

namespace qcut::transitions::ae {

inline Color quantize(Color color) {
  for (auto& v : color) v = std::nearbyint(std::clamp(v, 0.f, 255.f));
  return color;
}

inline Color straightMix(Color back, Color front) {
  const float opacity = front[3] / 255;
  const float alpha = front[3] + (1 - opacity) * back[3];
  for (unsigned c = 0; c < 3; ++c) {
    const float a = back[c] / (back[3] + 0.0255f);
    const float b = front[c] / (front[3] + 0.0255f);
    back[c] = std::min(1.f, a + opacity * (b - a)) * alpha;
  }
  back[3] = alpha;
  return back;
}

inline Color normal(Color base, Color layer, float opacity = 1) {
  // The normal blend unpremultiplies with an alpha floor of 1e-5.
  const float alpha = layer[3] * opacity;
  for (unsigned c = 0; c < 3; ++c) {
    if (alpha < 0.00255f) layer[c] *= alpha / 0.00255f;
    if (base[3] == 0) base[c] = 0;
  }
  const float remaining = 1 - alpha / 255;
  for (unsigned c = 0; c < 4; ++c) layer[c] = layer[c] * opacity + base[c] * remaining;
  return layer;
}

}  // namespace qcut::transitions::ae
