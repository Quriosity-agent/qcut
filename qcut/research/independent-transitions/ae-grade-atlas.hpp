#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions::ae {

inline Color gradeAtlas(Pixels atlas, Color input, int row, float amount) {
  static const Sampler size(289, 374);
  const float z = 16 * input[2] / 255;
  const float u = .5f + 16 * input[0] / 255;
  const float v = .5f + 16 * input[1] / 255 + 17 * (2 * row + (amount > 0));
  // A viewport-sized cube can cross the blue slice range by half a texel.
  // Keep the boundary slice and take the extra tap from the adjoining row.
  const auto tap = [&](float index) {
    const float slice = std::clamp(index, 0.f, 16.f);
    return size.sampleXY(atlas, 17 * slice + u, v + 17 * (index - slice));
  };
  const float lower = std::floor(z);
  return mixColor(input, mixColor(tap(lower), tap(std::ceil(z)), z - lower), std::abs(amount));
}

inline void buildViewportGrade(const Sampler& size, Output cube, Pixels atlas, int row, float amount) {
  // The intermediate RGBA8 target stores green slices, with blue across and red down.
  parallelPass(size, cube, [&](float x, float y, std::size_t) {
    const float u = x * 17 / size.width, green = std::floor(u);
    const Color identity{(y * 17 / size.height - .5f) * (255.f / 16), green * (255.f / 16),
                         ((u - green) * 17 - .5f) * (255.f / 16), 255};
    return std::abs(amount) > .01f ? gradeAtlas(atlas, identity, row, amount) : identity;
  });
}

inline Color sampleViewportGrade(const Sampler& size, Pixels cube, Color color) {
  if (color[3] <= 0) return {};
  const float scale = 16 / color[3], green = color[1] * scale;
  const float v = (color[0] * scale + .5f) / 17, blue = color[2] * scale + .5f;
  const auto sample = [&](float slice) {
    return texture(size, cube, {(17 * slice + blue) / 289, v});
  };
  const float lower = std::floor(green);
  auto result = mixColor(sample(lower), sample(std::ceil(green)), green - lower);
  for (auto& channel : result) channel *= color[3] / 255;
  return result;
}

}  // namespace qcut::transitions::ae
