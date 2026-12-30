#pragma once

#include "sampling.hpp"

namespace qcut::transitions::rgba8 {

// Texture interpolation retains four fractional bits before shader arithmetic.
inline float filteredByte(float byte) {
  return std::floor(byte * 16 + .5f) / 16;
}

inline float filtered(float byte) {
  return filteredByte(byte) / 255;
}

inline float mix(float src, float dst, float t) {
  return std::fma(t, dst, std::fma(-t, src, src));
}

// Scaling in float can turn a value just below a half-byte into a tie.
inline float toByte(float unit) { return std::nearbyint(255.0 * unit); }

inline Color texel(Color color) {
  for (auto& channel : color) channel = filteredByte(channel);
  return color;
}

inline Color sampleBytesXY(const Sampler& image, Pixels src, float x, float y) {
  const auto snap = [](float value) { return std::nearbyint(value * 256) / 256; };
  return texel(image.sampleXY(src, snap(x), snap(y)));
}

inline Color sampleXY(const Sampler& image, Pixels src, float x, float y) {
  auto color = sampleBytesXY(image, src, x, y);
  for (auto& channel : color) channel /= 255;
  return color;
}

}  // namespace qcut::transitions::rgba8
