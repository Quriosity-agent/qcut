#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

// The displacement is measured in output pixels and fixed at the center.
// Even a zero-amplitude wave retains both rotated antialiasing patterns.
inline void centerWave(const Sampler& image, Pixels src, Output dst, float amount, float wavelength,
                       float phase) {
  constexpr UV offsets[] = {{0, 0},         {.32f, .24f},   {-.24f, .32f},
                            {-.32f, -.24f}, {.24f, -.32f},  {.39f, .52f},
                            {-.52f, .39f},  {-.39f, -.52f}, {.52f, -.39f}};
  const float w = image.width, h = image.height;
  const float radius = .4f * std::min(w, h);
  std::vector<std::array<float, 9>> rows(image.height);
  for (std::size_t y = 0; y < image.height; ++y) {
    for (std::size_t i = 0; i < rows[y].size(); ++i) {
      const float cycles = (y + .5f + offsets[i].v) / wavelength + phase;
      rows[y][i] = amount * std::sin(6.283185307f * cycles);
    }
  }
  parallelPass(image, dst, [&](float x, float y, std::size_t) {
    Color sum{};
    const auto& shifts = rows[std::size_t(y)];
    for (std::size_t i = 0; i < shifts.size(); ++i) {
      const float u = x + offsets[i].u, v = y + offsets[i].v;
      const float dx = u - w * .5f, dy = v - h * .5f;
      const float weight = std::min(1.f, (dx * dx + dy * dy) / (radius * radius));
      const UV uv{(u + shifts[i] * weight) / w, v / h};
      if (!uv.inside()) continue;
      const auto pixel = texture(image, src, uv);
      for (int c = 0; c < 4; ++c) sum[c] += pixel[c];
    }
    for (auto& channel : sum) channel /= 9;
    return sum;
  });
}

}  // namespace qcut::transitions::ae
