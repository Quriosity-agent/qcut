#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include <array>
#include <vector>

namespace qcut::transitions::ae {

class SpectralGlow {
  std::vector<std::uint8_t> mask_, horizontal_, vertical_;
  std::array<float, 256> channel_{};
  float lastThreshold_ = -1;

  static Color overClear(Color result) {
    // The additive target blends against clear with SRC_ALPHA for all four channels.
    const float alpha = result[3] / 255;
    for (auto& value : result) value = std::min(value, 255.f) * alpha;
    return result;
  }

  void highlight(const Sampler& image, Pixels source, float threshold) {
    if (threshold != lastThreshold_) {
      lastThreshold_ = threshold;
      const float base = std::clamp(threshold, .01f, 1.f);
      for (std::size_t k = 0; k < channel_.size(); ++k) {
        const float value = smoothStep(base - .075f * threshold, base + .115f, k / 255.f);
        channel_[k] = 255 * std::pow(value, 1 / 2.2f);
      }
    }
    mask_.resize(source.size());
    parallelPass(image, mask_, [&](float, float, std::size_t i) {
      return Color{channel_[source[i]], channel_[source[i + 1]], channel_[source[i + 2]],
                   float(source[i + 3])};
    });
  }

  static void scatter(const Sampler& image, Pixels src, const Sampler& grid, Output dst, int radius,
                      bool vertical) {
    const int taps = std::min(100, radius * 4 / 5);
    std::array<float, 101> weights{1};
    float sum = 1;
    const float sigma = .4f * radius;
    for (int k = 1; k <= taps; ++k) {
      weights[k] = std::exp(-.5f * (k * k) / (sigma * sigma));
      sum += 2 * weights[k];
    }
    const float delta =
        std::min(grid.width, grid.height) / (800.f * (vertical ? grid.height : grid.width));
    parallelPass(grid, dst, [&](float x, float y, std::size_t) {
      const float u = x / grid.width, v = y / grid.height;
      auto result = texture(image, src, {u, v});
      for (int k = 1; k <= taps; ++k) {
        const float dx = vertical ? 0 : k * delta, dy = vertical ? k * delta : 0;
        const UV a{u - dx, v - dy}, b{u + dx, v + dy};
        const auto left = a.inside() ? texture(image, src, a) : Color{};
        const auto right = b.inside() ? texture(image, src, b) : Color{};
        for (int c = 0; c < 4; ++c) result[c] += weights[k] * (left[c] + right[c]);
      }
      for (auto& value : result) value /= sum;
      return result;
    });
  }

 public:
  void add(const Sampler& image, Pixels source, Output dst, float threshold, float strength,
           int radius, float resolution) {
    if (strength == 0) {
      parallelPass(image, dst, [&](float, float, std::size_t i) {
        return overClear(readColor(source, i));
      });
      return;
    }
    highlight(image, source, threshold);
    const Sampler grid(std::max(1.f, image.width * resolution),
                       std::max(1.f, image.height * resolution));
    horizontal_.resize(grid.width * grid.height * 4);
    vertical_.resize(horizontal_.size());
    scatter(image, mask_, grid, horizontal_, radius, false);
    scatter(grid, horizontal_, grid, vertical_, radius, true);
    parallelPass(image, dst, [&](float x, float y, std::size_t i) {
      const auto light = texture(grid, vertical_, {x / image.width, y / image.height});
      const float gain = strength / std::max(1.f, light[3] * strength / 255);
      auto result = readColor(source, i);
      for (int c = 0; c < 3; ++c) result[c] += gain * light[c];
      result[3] += gain * light[3] * (1 - result[3] / 255);
      return overClear(result);
    });
  }
};

inline Color channelOffset(const Sampler& image, Pixels source, float x, float y, std::size_t i,
                           float offsetX, float offsetY) {
  const float u = x / image.width, v = y / image.height;
  const float dx = .2f * offsetX * (1 - u) * u;
  const float dy = .2f * offsetY * (1 - v) * v;
  const auto red = texture(image, source, {u + dx, v - dy});
  const auto blue = texture(image, source, {u - dx, v + dy});
  return {red[0], float(source[i + 1]), blue[2], (red[3] + source[i + 3] + blue[3]) / 3};
}

}  // namespace qcut::transitions::ae
