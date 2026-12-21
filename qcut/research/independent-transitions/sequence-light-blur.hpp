#pragma once

#include "ae-layers.hpp"
#include <vector>
#include <cstring>

namespace qcut::transitions {

inline float sequenceLinearLight(float channel) {
  static const auto gamma = [] {
    std::array<float, 4081> table;
    for (unsigned k = 0; k < table.size(); ++k) table[k] = std::pow(k / 4080.f, 2.2f);
    return table;
  }();
  return gamma[int(channel * 16 + .5f)];
}

// Constant neighborhoods survive normalized Gaussian passes in linear light.
template <unsigned Channels>
inline bool sequenceUniformSpan(const std::uint8_t* origin, int first, int last, int stride) {
  const auto* value = origin + first * stride;
  for (int pos = first + 1; pos <= last; ++pos)
    if (std::memcmp(value, origin + pos * stride, Channels) != 0) return false;
  return true;
}

// A reduced image can still have dozens of taps per output pixel.
template <std::size_t TilePixels, class Pixel>
inline void sequenceLightPass(const Sampler& image, Output out, Pixel pixel) {
  ae::parallelRows<TilePixels>(
      image, [&](std::size_t begin, std::size_t end) { ae::passRows(image, out, pixel, begin, end); });
}

template <unsigned Channels = 4, std::size_t TilePixels = 16384>
inline void sequenceLightBlur(const Sampler& image, Pixels src, Output out, int radius, bool vertical,
                              bool linearize, float spacing = 1, float contrast = 1) {
  static_assert(Channels == 1 || Channels == 4);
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
  sequenceLightPass<TilePixels>(image, out, [&](float x, float y, std::size_t index) {
    Color result{};
    const int pos = vertical ? int(y) : int(x);
    const auto* origin = src.data() + index - pos * stride;
    if (linearize && contrast == 1 && spacing > 0) {
      const int first = std::max(0, pos + taps.front().distance);
      const int last = std::min(length - 1, pos + taps.back().distance + 1);
      if (sequenceUniformSpan<Channels>(origin, first, last, stride)) {
        for (unsigned k = 0; k < Channels; ++k) result[k] = src[index + k];
        return result;
      }
    }
    for (auto tap : taps) {
      const int a = std::clamp(pos + tap.distance, 0, length - 1) * stride;
      const int b = std::clamp(pos + tap.distance + 1, 0, length - 1) * stride;
      for (unsigned k = 0; k < Channels; ++k) {
        const float s = origin[a + k] + tap.amount * (origin[b + k] - origin[a + k]);
        result[k] += tap.coefficient * (linearize ? sequenceLinearLight(s) : s);
      }
    }
    for (unsigned k = 0; k < Channels; ++k) {
      auto& c = result[k];
      c = linearize ? 255 * std::pow(std::clamp(c / sum, 0.f, 1.f), 1 / 2.2f) : c / sum;
    }
    return result;
  });
}
}  // namespace qcut::transitions
