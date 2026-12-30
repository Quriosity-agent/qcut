#pragma once

#include "sampling.hpp"
#include <string_view>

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
  const float cover = alpha < 0.00255f ? alpha / 0.00255f : 1;
  for (unsigned c = 0; c < 3; ++c) layer[c] *= cover;
  if (base[3] == 0) base = {0, 0, 0, base[3]};
  const float remaining = 1 - alpha / 255;
  for (unsigned c = 0; c < 4; ++c) layer[c] = layer[c] * opacity + base[c] * remaining;
  return layer;
}

enum class BlendMode { Normal, Add, Lighten, Screen, Multiply, Overlay, SoftLight, ColorBurn, ColorDodge, Interpolate, DarkerColor };

inline BlendMode parseBlend(std::string_view mode) {
  if (mode == "normal") return BlendMode::Normal;
  if (mode == "add") return BlendMode::Add;
  if (mode == "color-burn") return BlendMode::ColorBurn;
  if (mode == "color-dodge") return BlendMode::ColorDodge;
  if (mode == "overlay") return BlendMode::Overlay;
  if (mode == "interpolate") return BlendMode::Interpolate;
  if (mode == "soft-light") return BlendMode::SoftLight;
  if (mode == "multiply") return BlendMode::Multiply;
  if (mode == "darker-color") return BlendMode::DarkerColor;
  if (mode == "lighten") return BlendMode::Lighten;
  if (mode == "screen") return BlendMode::Screen;
  throw std::invalid_argument("Unsupported AE blend mode");
}

inline Color composite(Color base, Color layer, float weight, BlendMode mode) {
  if (mode == BlendMode::Normal) return normal(base, layer, weight);
  if (mode == BlendMode::Interpolate) {
    // Adjustment layers interpolate straight RGB independently of alpha.
    const float alpha = std::lerp(base[3], layer[3], weight);
    for (unsigned c = 0; c < 3; ++c) {
      const float a = base[c] / std::max(base[3], .00255f);
      const float b = layer[c] / std::max(layer[3], .00255f);
      base[c] = alpha * std::lerp(a, b, weight);
    }
    base[3] = alpha;
    return base;
  }
  if (layer[3] == 0) return base;
  if (base[3] == 0) base = {0, 0, 0, base[3]};
  const float af = layer[3] * weight / 255, ab = base[3] / 255;
  // Darker Color selects a whole RGB triple in straight space.
  const auto luminance = [](Color p) { return .2989f * p[0] + .587f * p[1] + .114f * p[2]; };
  const bool preferLayer = mode == BlendMode::DarkerColor &&
                           luminance(layer) * base[3] <= luminance(base) * layer[3];
  for (unsigned c = 0; c < 3; ++c) {
    const float front = layer[c] * weight, back = base[c];
    float overlap = 0;
    if (mode == BlendMode::DarkerColor) overlap = preferLayer ? back * af : front * ab;
    if (mode == BlendMode::Lighten) overlap = std::min(back * af, front * ab);
    if (mode == BlendMode::Screen) overlap = back * front / 255;
    if (mode == BlendMode::Multiply) overlap = back * af + front * ab - back * front / 255;
    if (mode == BlendMode::Overlay || mode == BlendMode::SoftLight ||
        mode == BlendMode::ColorBurn || mode == BlendMode::ColorDodge) {
      const float x = ab > 0 ? back / base[3] : 0;
      const float y = layer[c] / layer[3];
      float color = x <= .5f ? 2 * x * y : 1 - 2 * (1 - x) * (1 - y);
      if (mode == BlendMode::ColorBurn)
        color = x >= 1 ? 1 : y <= 0 ? 0 : std::max(0.f, 1 - (1 - x) / y);
      if (mode == BlendMode::ColorDodge)
        color = x == 0 ? 0 : y >= 1 ? 1 : std::min(1.f, x / (1 - y));
      if (mode == BlendMode::SoftLight) {
        const float lift = x < .25f ? x * ((16 * x - 12) * x + 3) : std::sqrt(x) - x;
        color = x + (2 * y - 1) * (y < .5f ? x * (1 - x) : lift);
      }
      overlap = back * af + front * ab - color * ab * af * 255;
    }
    base[c] = back + front - overlap;
  }
  base[3] += (255 - base[3]) * af;
  return base;
}

}  // namespace qcut::transitions::ae
