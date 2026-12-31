#pragma once

#include "ae-transform.hpp"
#include "sampling-rgba8.hpp"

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
  float smoothness2_, densityScale_;
  static constexpr float startScale = 1.02f, stopScale = .98f;
  // Subtract after quantizing both scales to the uniform precision. Rounding
  // this span to .04 changes the number of taps at a few ring boundaries.
  static constexpr float span = startScale - stopScale;

 public:
  explicit RadialPrism(float amount, float smoothness = 1, bool fixedDensity = false)
      : smoothness2_(std::clamp(smoothness * smoothness, 0.f, 1.f)) {
    amount = std::clamp(amount, 0.f, 4.f);
    // Older prism passes scale displacement only, keeping their sampling density.
    densityScale_ = fixedDensity ? 1.f : amount;
    const float start = 1 / (1 + .02f * amount);
    const float stop = 1 / (1 - .02f * amount);
    const auto limit = std::min(43, std::max(2, int(11 * densityScale_)));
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
    const float taps = std::max(2.f, densityScale_ * extent);
    const int count = std::clamp(int(std::lerp(2.f, taps, smoothness2_)), 2, 43);
    const auto& kernel = kernels_[count];
    Color sum{};
    for (int i = 0; i <= count; ++i) {
      const auto& tap = kernel.taps[i];
      const UV uv{mirror(.5f + u * tap.scale), mirror(.5f + v * tap.scale)};
      const auto pixel = rgba8::sampleXY(size, input, uv.u * size.width, uv.v * size.height);
      for (int c = 0; c < 4; ++c) sum[c] += pixel[c] * tap.weight[c];
    }
    // Preserve normalized half steps until the RGBA8 store.
    for (int c = 0; c < 4; ++c) sum[c] = rgba8::toByte(sum[c] / kernel.total[c]);
    return sum;
  }
};

}  // namespace qcut::transitions::ae
