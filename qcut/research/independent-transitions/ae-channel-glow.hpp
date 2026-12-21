#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

class ChannelGlow {
  std::vector<std::uint8_t> horizontal_, vertical_;

  static void convolve(const Sampler& image, Pixels src, Output out, bool horizontal) {
    static const auto weights = [] {
      std::array<float, 14> taps{};
      constexpr float sigma = 20.f * (240.f / 360.f) / 2.4f;
      float total = 0;
      for (int i = 0; i < 14; ++i) {
        taps[i] = std::exp(-float(i * i) / (2 * sigma * sigma));
        total += (i ? 2 : 1) * taps[i];
      }
      for (float& value : taps) value /= total;
      return taps;
    }();
    const int extent = int(horizontal ? image.width : image.height);
    const auto stride = horizontal ? 4 : 4 * image.width;
    std::vector<std::size_t> taps(extent + 26);
    for (int i = -13; i < extent + 13; ++i) {
      const int phase = (i < 0 ? -i - 1 : i) % (2 * extent);
      taps[13 + i] = stride * std::min(phase, 2 * extent - phase - 1);
    }
    parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const auto center = std::size_t(horizontal ? x : y);
      const auto* line = src.data() + (i - center * stride);
      Color result{};
      for (int j = 0; j < 27; ++j) {
        const auto* sample = line + taps[center + j];
        for (unsigned c = 0; c < 3; ++c) result[c] += sample[c] * weights[std::abs(j - 13)];
      }
      return result;
    });
  }

 public:
  void add(const Sampler& image, Pixels input, Output out, float threshold, float intensity = 1) {
    const std::size_t w = std::min<std::size_t>(240, image.width);
    const Sampler grid(w, std::max<std::size_t>(1, image.height * w / image.width));

    horizontal_.resize(grid.width * grid.height * 4);
    vertical_.resize(horizontal_.size());
    parallelPass(grid, horizontal_, [&](float x, float y, std::size_t) {
      auto rgb = texture(image, input, {x / grid.width, y / grid.height});
      for (int c = 0; c < 3; ++c)
        rgb[c] = smoothStep(threshold - .075f, threshold + .075f, rgb[c] / 255.f) * 255;
      return rgb;
    });
    convolve(grid, horizontal_, vertical_, true);
    convolve(grid, vertical_, horizontal_, false);
    parallelPass(image, out, [&](float x, float y, std::size_t i) {
      auto src = readColor(input, i);
      const auto glow = texture(grid, horizontal_, {x / image.width, y / image.height});
      for (int c = 0; c < 3; ++c) src[c] = std::min(src[3], src[c] + glow[c] * intensity);
      return src;
    });
  }
};

}  // namespace qcut::transitions::ae
