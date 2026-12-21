#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

class ChannelGlow {
  std::vector<std::uint8_t> horizontal_, vertical_;

 public:
  enum class Profile { Compact, Wide };

 private:
  // The wide kernel spaces fractional taps beyond the 46-sample limit.
  // Fold the bilinear fractions into the two neighboring texel weights.
  static std::vector<float> kernel(Profile profile) {
    const bool wide = profile == Profile::Wide;
    const float radius = wide ? 50.f : 20.f * (240.f / 360.f);
    const float sigma = radius / 2.4f;
    const float step = wide ? radius / 46 : 1;
    std::vector<float> taps{1};
    float total = 1;
    for (float d = 1; d <= radius; d += step) {
      const float weight = std::exp(-(d * d) / (2 * sigma * sigma));
      const float delta = std::nearbyint(d * 256) / 256;
      const int left = int(delta);
      const float right = (delta - left) * weight;
      taps.resize(std::size_t(std::ceil(delta)) + 1);
      taps[left] += weight - right;
      if (right > 0) taps[left + 1] += right;
      total += 2 * weight;
    }
    for (auto& value : taps) value /= total;
    return taps;
  }

  static void convolve(const Sampler& image, Pixels src, Output out, bool horizontal,
                       const std::vector<float>& weights) {
    const int radius = int(weights.size()) - 1;
    const int extent = int(horizontal ? image.width : image.height);
    const auto stride = horizontal ? 4 : 4 * image.width;
    std::vector<std::size_t> taps(extent + 2 * radius);
    for (int i = -radius; i < extent + radius; ++i) {
      const int phase = (i < 0 ? -i - 1 : i) % (2 * extent);
      taps[radius + i] = stride * std::min(phase, 2 * extent - phase - 1);
    }
    parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const auto center = std::size_t(horizontal ? x : y);
      const auto* line = src.data() + (i - center * stride);
      Color result{};
      for (int j = 0; j <= 2 * radius; ++j) {
        const auto* sample = line + taps[center + j];
        for (unsigned c = 0; c < 3; ++c) result[c] += sample[c] * weights[std::abs(j - radius)];
      }
      return result;
    });
  }

 public:
  void add(const Sampler& image, Pixels input, Output out, float threshold,
           float intensity = 1, Profile profile = Profile::Compact) {
    static const auto compact = kernel(Profile::Compact);
    static const auto wide = kernel(Profile::Wide);
    const auto& weights = profile == Profile::Wide ? wide : compact;
    const std::size_t w = std::min<std::size_t>(profile == Profile::Wide ? 360 : 240, image.width);
    const Sampler grid(w, std::max<std::size_t>(1, image.height * w / image.width));

    horizontal_.resize(grid.width * grid.height * 4);
    vertical_.resize(horizontal_.size());
    parallelPass(grid, horizontal_, [&](float x, float y, std::size_t) {
      auto rgb = texture(image, input, {x / grid.width, y / grid.height});
      for (int c = 0; c < 3; ++c)
        rgb[c] = smoothStep(threshold - .075f, threshold + .075f, rgb[c] / 255.f) * 255;
      return rgb;
    });
    convolve(grid, horizontal_, vertical_, true, weights);
    convolve(grid, vertical_, horizontal_, false, weights);
    parallelPass(image, out, [&](float x, float y, std::size_t i) {
      auto src = readColor(input, i);
      const auto glow = texture(grid, horizontal_, {x / image.width, y / image.height});
      for (int c = 0; c < 3; ++c) src[c] = std::min(src[3], src[c] + glow[c] * intensity);
      return src;
    });
  }
};

}  // namespace qcut::transitions::ae
