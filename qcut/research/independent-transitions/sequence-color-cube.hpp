#pragma once

#include "sampling.hpp"

namespace qcut::transitions {

inline Color sequenceColorCube(Pixels lut, Color c, float strength, bool premultiplied = false) {
  constexpr float count = 63;
  if (strength == 0 || (premultiplied && c[3] <= 0)) return c;
  const float range = premultiplied ? c[3] : 255;
  const auto channel = [&](unsigned k) { return count * std::clamp(c[k] / range, 0.f, 1.f); };
  const float x = channel(0), y = channel(1), z = channel(2);
  const auto slice = [&](int k) {
    return Sampler(512, 512).sampleXY(lut, (k % 8) * 64 + .5f + x, (k / 8) * 64 + .5f + y);
  };
  const auto graded = mixColor(slice(int(z)), slice(int(std::ceil(z))), z - int(z));
  for (int j = 0; j < 3; ++j) c[j] = std::lerp(c[j], graded[j] * (range / 255), strength);
  return c;
}

}  // namespace qcut::transitions
