#pragma once

#include "ae-layers.hpp"
#include <vector>

namespace qcut::transitions {

inline float sequenceLinearLight(float channel) {
  static const auto gamma = [] {
    std::array<float, 4081> table;
    for (unsigned k = 0; k < table.size(); ++k) table[k] = std::pow(k / 4080.f, 2.2f);
    return table;
  }();
  return gamma[int(channel * 16 + .5f)];
}

inline void sequenceLightBlur(const Sampler& image, Pixels src, Output out, int radius, bool vertical,
                              bool linearize, float spacing = 1, float contrast = 1) {
  if (radius <= 0) {
    std::copy(src.begin(), src.end(), out.begin());
    return;
  }
  const int length = int(vertical ? image.height : image.width);
  const int stride = vertical ? int(image.width) * 4 : 4;
  const float step = spacing * std::min(image.width, image.height) / 720.f;
  struct Tap {
    int distance;
    float coefficient, amount;
  };
  std::vector<Tap> taps;
  float sum = 0;
  for (int j = -radius; j <= radius; ++j) {
    const float delta = std::nearbyint(256 * step * j) / 256;
    const float z = j * (3.75f / radius);
    const float gaussian = std::exp(-.5f * z * z);
    const float k = contrast == 1 ? gaussian : (gaussian - .5f) * contrast + .5f;
    const int distance = std::floor(delta);
    taps.push_back({distance, k, delta - distance});
    sum += k;
  }
  ae::parallelPass(image, out, [&](float x, float y, std::size_t index) {
    Color result{};
    const int pos = vertical ? int(y) : int(x);
    const auto* origin = src.data() + index - pos * stride;
    for (auto tap : taps) {
      const int a = std::clamp(pos + tap.distance, 0, length - 1) * stride;
      const int b = std::clamp(pos + tap.distance + 1, 0, length - 1) * stride;
      for (int k = 0; k < 4; ++k) {
        const float s = origin[a + k] + tap.amount * (origin[b + k] - origin[a + k]);
        result[k] += tap.coefficient * (linearize ? sequenceLinearLight(s) : s);
      }
    }
    for (float& c : result) c = linearize ? 255 * std::pow(std::clamp(c / sum, 0.f, 1.f), 1 / 2.2f) : c / sum;
    return result;
  });
}
}  // namespace qcut::transitions
