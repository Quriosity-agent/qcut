#pragma once

#include "sampling-rgba8.hpp"

namespace qcut::transitions {

template <bool Filtered = false>
inline Color sequenceColorCube(Pixels lut, Color c, float strength, bool premultiplied = false) {
  constexpr float count = 63;
  if (strength == 0 || (premultiplied && c[3] <= 0)) return c;
  const float range = premultiplied ? c[3] : 255;
  const auto channel = [&](unsigned k) { return count * std::clamp(c[k] / range, 0.f, 1.f); };
  const float x = channel(0), y = channel(1), z = channel(2);
  const auto slice = [&](int k) {
    const float u = (k % 8) * 64 + .5f + x;
    const float v = (k / 8) * 64 + .5f + y;
    if constexpr (Filtered) return rgba8::sampleBytesXY(Sampler(512, 512), lut, u, v);
    return Sampler(512, 512).sampleXY(lut, u, v);
  };
  const auto graded = mixColor(slice(int(z)), slice(int(std::ceil(z))), z - int(z));
  for (int j = 0; j < 3; ++j) c[j] = std::lerp(c[j], graded[j] * (range / 255), strength);
  return c;
}

}  // namespace qcut::transitions
