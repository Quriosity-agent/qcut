#pragma once

#include "ae-inputs.hpp"
#include "ae-layers.hpp"

namespace qcut::transitions::ae {

inline void dilateAlpha(const Sampler& image, Pixels input, Output out, float radius,
                        std::vector<std::uint8_t>& work) {
  if (radius < .01f) {
    std::copy(input.begin(), input.end(), out.begin());
    return;
  }
  const float reach = std::min(image.width, image.height) * radius / 60;
  if (!AEInputs::opaque(input)) {
    work.resize(input.size());
    const auto maxAlpha = [&](Pixels src, float x, float y, int dx, int dy) {
      float peak = image.sampleXY(src, x, y)[3];
      for (int k = 1; k <= 15 && peak < 255; ++k) {
        for (int sign : {-1, 1}) {
          const float delta = k * sign * reach / 15;
          const float u = x + dx * delta, v = y + dy * delta;
          if (dx && (u < 0 || u > image.width)) continue;
          peak = std::max(peak, image.sampleXY(src, u, v)[3]);
        }
      }
      return peak;
    };
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      return Color{0, 0, 0, maxAlpha(input, x, y, 1, 0)};
    });
    parallelPass(image, work, [&](float x, float y, std::size_t i) {
      auto c = readColor(input, i);
      c[3] = maxAlpha(out, x, y, 0, 1);
      for (int k = 0; k < 3; ++k) c[k] *= c[3] / 255;
      return c;
    });
    input = work;
  }

  // Even opaque footage receives the nine-tap color pass after the alpha kernel.
  const float step = reach / 5;
  parallelPass(image, out, [&](float x, float y, std::size_t) {
    Color c{};
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        const float weight = i && j ? .05f : i || j ? .15f : .2f;
        auto point = image.sampleXY(input, x + i * step, y + j * step);
        for (int k = 0; k < 4; k++) c[k] += weight * point[k];
      }
    return c;
  });
}

}  // namespace qcut::transitions::ae
