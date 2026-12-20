#pragma once

#include "ae-transform.hpp"

namespace qcut::transitions::ae {

class RadialPrism {
  struct Tap {
    float scale;
    Color weight;
  };
  struct Kernel {
    std::array<Tap, 44> taps;
    Color total{};
  };
  // The farthest corner has density 4 * 12.8 * sqrt(sqrt(.5)) < 44.
  std::array<Kernel, 44> kernels_{};
  float amount_, smoothness2_;
  static constexpr float startScale = 1.02f, stopScale = .98f;
  // Subtract after quantizing both scales to the uniform precision. Rounding
  // this span to .04 changes the number of taps at a few ring boundaries.
  static constexpr float span = startScale - stopScale;

 public:
  explicit RadialPrism(float amount, float smoothness = 1)
      : amount_(std::clamp(amount, 0.f, 4.f)),
        smoothness2_(std::clamp(smoothness * smoothness, 0.f, 1.f)) {
    const float start = 1 / (1 + .02f * amount_);
    const float stop = 1 / (1 - .02f * amount_);
    const auto limit = std::min(43, std::max(2, int(11 * amount_)));
    for (int n = 2; n <= limit; ++n) {
      auto& kernel = kernels_[n];
      for (int i = 0; i <= n; ++i) {
        const float t = float(i) / n;
        const float bias = std::pow(std::max(.001f, 1 - t), 1.08f);
        const float red = std::max(0.f, t * 2 - 1), blue = std::max(0.f, 1 - t * 2);
        const Color weight{red * bias, (1 - red - blue) * bias, blue * bias, 1};
        kernel.taps[i] = {std::lerp(start, stop, t), weight};
        for (int c = 0; c < 4; ++c) kernel.total[c] += weight[c];
      }
    }
  }

  Color sample(const Sampler& size, Pixels input, float x, float y) const {
    const float u = x / size.width - .5f, v = y / size.height - .5f;
    const float density = (80.f * span) * 4 * std::sqrt(std::sqrt(u * u + v * v));
    const float extent = smoothness2_ > .3f ? std::max(6.f, density) : 80.f * span;
    const float taps = std::max(2.f, amount_ * extent);
    const int count = std::clamp(int(std::lerp(2.f, taps, smoothness2_)), 2, 43);
    const auto& kernel = kernels_[count];
    Color sum{};
    for (int i = 0; i <= count; ++i) {
      const auto& tap = kernel.taps[i];
      const UV uv{mirror(.5f + u * tap.scale), mirror(.5f + v * tap.scale)};
      const auto pixel = texture(size, input, uv);
      for (int c = 0; c < 4; ++c) sum[c] += pixel[c] * tap.weight[c];
    }
    for (int c = 0; c < 4; ++c) sum[c] /= kernel.total[c];
    return sum;
  }
};

}  // namespace qcut::transitions::ae
