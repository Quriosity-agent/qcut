#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "sampling-rgba8.hpp"
#include <vector>

namespace qcut::transitions::ae {

class SpinPrism {
  struct Band {
    float c, s;
    Color weight;
  };
  // The angular span is pi radians. At smoothness .25 the density rounds
  // down to 32 intervals, independent of the animated displacement.
  static constexpr int count = 32;
  std::array<Band, count + 1> bands_{};
  Color norm_{};
  double amount_;

 public:
  explicit SpinPrism(double amount) : amount_(std::clamp(amount, 0., .25)) {
    if (!amount_) return;
    constexpr Color start{0, .47843093f, 1, 1};
    constexpr Color middle{.7529425f, 1, 0, 1};
    constexpr Color end{1, .05620933f, .45593258f, 1};
    for (int i = 0; i <= count; ++i) {
      const float t = float(i) / count;
      const float angle = amount_ * (90 - 180 * t) * radians;
      const float scale = std::lerp(1 / (1 + .1f * amount_), 1 / (1 - .1f * amount_), t);
      auto& band = bands_[i];
      band.c = std::cos(angle) * scale;
      band.s = std::sin(angle) * scale;
      const float bias = std::pow(std::max(.001f, 1 - t), 1.4f);
      for (int c = 0; c < 4; ++c) {
        const float tint = t < .5f ? std::lerp(start[c], middle[c], t * 2)
                                  : std::lerp(middle[c], end[c], t * 2 - 1);
        band.weight[c] = c == 3 ? 1 : tint * bias;
        norm_[c] += band.weight[c];
      }
    }
  }

  struct Plate {
    Sampler size;
    Pixels pixels;
  };

  Plate render(const Sampler& image, Pixels src, std::vector<std::uint8_t>& scratch) const {
    if (!amount_) return {image, src};
    const double ratio = std::max(.4, 1 - 5 * amount_);
    auto scaled = [&](std::size_t n) { return std::max(std::size_t(1), std::size_t(n * ratio)); };
    const Sampler small{scaled(image.width), scaled(image.height)};
    scratch.resize(small.width * small.height * 4);
    parallelPass(small, scratch, [&](float x, float y, std::size_t) {
      const float u = (x / small.width - .5f) * small.width;
      const float v = (y / small.height - .5f) * small.height;
      Color sum{};
      for (const auto& band : bands_) {
        const UV q{mirror(.5f + (u * band.c + v * band.s) / small.width),
                   mirror(.5f + (v * band.c - u * band.s) / small.height)};
        const auto pixel = rgba8::sampleBytesXY(image, src, q.u * image.width, q.v * image.height);
        for (int c = 0; c < 4; ++c) sum[c] += pixel[c] * band.weight[c];
      }
      for (int c = 0; c < 4; ++c) sum[c] /= norm_[c];
      return sum;
    });
    return {small, scratch};
  }

  void draw(const Sampler& image, Pixels src, Output dst,
            std::vector<std::uint8_t>& scratch) const {
    if (!amount_) {
      std::copy(src.begin(), src.end(), dst.begin());
      return;
    }
    const auto plate = render(image, src, scratch);
    parallelPass(image, dst, [&](float x, float y, std::size_t) {
      return texture(plate.size, plate.pixels, {x / image.width, y / image.height});
    });
  }
};

}  // namespace qcut::transitions::ae
