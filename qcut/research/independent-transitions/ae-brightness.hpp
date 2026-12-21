#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions::ae {

inline void adjustBrightness(const Sampler& image, Pixels source, Output target, float amount) {
  if (amount == 0) {
    if (source.data() != target.data()) std::copy(source.begin(), source.end(), target.begin());
    return;
  }
  const float intensity = amount <= .7f ? .3f * amount : .6333f * amount - .2333f;
  const float exponent = amount < 0 ? 1 / (1 - 2.5f * amount) : 1 + 5 * intensity;
  const float lift = std::min(0.f, amount) * .01f;
  std::array<float, 256> lut;
  for (unsigned j = 0; j < lut.size(); ++j) {
    const float input = std::max(0.f, j / 255.f + lift);
    lut[j] = 255 * (1 - std::pow(1 - input, exponent));
  }
  parallelPass(image, target, [&](float, float, std::size_t i) {
    return Color{lut[source[i]], lut[source[i + 1]], lut[source[i + 2]], float(source[i + 3])};
  });
}

}  // namespace qcut::transitions::ae
