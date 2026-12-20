#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include <vector>

namespace qcut::transitions::ae {

class SpinPrism {
  struct Band {
    float c, s;
    Color weight;
  };
  static constexpr int maximum = 32;
  struct Kernel {
    std::array<Band, maximum + 1> bands{};
    Color norm{};
  };
  std::array<Kernel, maximum + 1> kernels_{};
  double amount_;

  void prepare(int count) {
    auto& kernel = kernels_[count];

    constexpr Color start{0, .47843093f, 1, 1};
    constexpr Color middle{.7529425f, 1, 0, 1};
    constexpr Color end{1, .05620933f, .45593258f, 1};
    for (int i = 0; i <= count; ++i) {
      const float t = float(i) / count;
      const float angle = amount_ * (90 - 180 * t) * radians;
      const float scale = std::lerp(1 / (1 + .1f * amount_), 1 / (1 - .1f * amount_), t);
      auto& band = kernel.bands[i];
      band.c = std::cos(angle) * scale;
      band.s = std::sin(angle) * scale;
      const float bias = std::pow(std::max(.001f, 1 - t), 1.08f);
      for (int c = 0; c < 4; ++c) {
        const float tint = t < .5f ? std::lerp(start[c], middle[c], t * 2)
                                  : std::lerp(middle[c], end[c], t * 2 - 1);
        band.weight[c] = c == 3 ? 1 : tint * bias;
        kernel.norm[c] += band.weight[c];
      }
    }
  }

 public:
  explicit SpinPrism(double amount) : amount_(std::clamp(amount, 0., .25)) {
    if (!amount_) return;
    for (int i = 10; i <= maximum; ++i) prepare(i);
  }

  void draw(const Sampler& image, Pixels src, Output dst,
            std::vector<std::uint8_t>& scratch) const {
    if (!amount_) {
      std::copy(src.begin(), src.end(), dst.begin());
      return;
    }
    const double ratio = std::max(.4, 1 - 5 * amount_);
    auto scaled = [&](std::size_t n) { return std::max(std::size_t(1), std::size_t(n * ratio)); };
    const Sampler small{scaled(image.width), scaled(image.height)};
    scratch.resize(small.width * small.height * 4);
    parallelPass(small, scratch, [&](float x, float y, std::size_t) {
      const float u = (x / small.width - .5f) * image.width;
      const float v = (y / small.height - .5f) * image.height;
      // Approximate angular sample density with the traveled arc in output pixels.
      const float travel = amount_ * std::hypot(u, v);
      const int count = std::clamp(int(10 + 7 * std::sqrt(travel)), 10, maximum);
      const auto& kernel = kernels_[count];
      Color sum{};
      for (int i = 0; i <= count; ++i) {
        const auto& band = kernel.bands[i];
        const UV q{mirror(.5f + (u * band.c + v * band.s) / image.width),
                   mirror(.5f + (v * band.c - u * band.s) / image.height)};
        const auto pixel = texture(image, src, q);
        for (int c = 0; c < 4; ++c) sum[c] += pixel[c] * band.weight[c];
      }
      for (int c = 0; c < 4; ++c) sum[c] /= kernel.norm[c];
      return sum;
    });
    parallelPass(image, dst, [&](float x, float y, std::size_t) {
      return texture(small, scratch, {x / image.width, y / image.height});
    });
  }
};

}  // namespace qcut::transitions::ae
