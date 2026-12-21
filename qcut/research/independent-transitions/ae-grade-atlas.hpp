#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions::ae {

inline Color gradeAtlas(Pixels atlas, Color input, int row, float amount) {
  static const Sampler size(289, 374);
  const float z = 16 * input[2] / 255;
  const float u = .5f + 16 * input[0] / 255;
  const float v = .5f + 16 * input[1] / 255 + 17 * (2 * row + (amount > 0));
  const auto lower = size.sampleXY(atlas, 17 * std::floor(z) + u, v);
  const auto upper = size.sampleXY(atlas, 17 * std::ceil(z) + u, v);
  return mixColor(input, mixColor(lower, upper, z - std::floor(z)), std::abs(amount));
}

}  // namespace qcut::transitions::ae
