#pragma once

#include "ae-layers.hpp"
#include <vector>

namespace qcut::transitions::ae {

class GaussianBlur {
  struct Tap {
    float fraction, weight;
    int offset;
  };
  std::vector<Tap> taps_;
  float samples_;

  static float samples(float amount) {
    if (amount <= 30) return std::max(2.f, (.5f * amount + 2) * .78f);
    if (amount <= 100) return (.5f * amount + 10) * .66f;
    return (.25f * amount + 50) * .7f;
  }

  // Sample in gamma space, linearize each tap, then quantize between passes.
  void convolve(Pixels src, Output dst, bool vertical, float radius) {
    const auto extent = int(vertical ? size.height : size.width);
    const auto stride = vertical ? int(size.width) * 4 : 4;
    taps_.clear();
    for (int i = 1; i <= samples_; ++i) {
      const float t = i / samples_;
      const float delta = std::nearbyint(t * radius * 256) / 256;
      taps_.push_back({delta - int(delta), std::exp(-3.125f * t * t), int(delta)});
    }
    static const auto linear = [] {
      std::array<float, 256 * 16> table{};
      for (std::size_t i = 0; i < table.size(); ++i) table[i] = std::pow(i / (255.f * 16), 2.2f);
      return table;
    }();
    parallelPass(size, dst, [&](float x, float y, std::size_t index) {
      const int at = int(vertical ? y : x);
      Color result{};
      float sum = 0;
      const auto add = [&](int pos, int sign, Tap tap) {
        const float d = pos + sign * tap.fraction;
        if (d < -.5f || d > extent - .5f) return;
        const auto first = std::ptrdiff_t(index) + (std::clamp(pos, 0, extent - 1) - at) * stride;
        const auto next = std::ptrdiff_t(index) + (std::clamp(pos + sign, 0, extent - 1) - at) * stride;
        for (int c = 0; c < 4; ++c) {
          const float a = src[first + c], b = src[next + c];
          const float sample = a + tap.fraction * (b - a);
          result[c] += tap.weight * (c == 3 ? sample : linear[int(sample * 16 + .5f)]);
        }
        sum += tap.weight;
      };
      add(at, 1, {0, 1, 0});
      for (const auto tap : taps_) {
        add(at - tap.offset, -1, tap);
        add(at + tap.offset, 1, tap);
      }
      for (int c = 0; c < 3; ++c) result[c] = 255 * std::pow(result[c] / sum, 1 / 2.2f);
      result[3] /= sum;
      return result;
    });
  }

  static std::size_t reduce(std::size_t dimension, float amount) {
    return std::max<std::size_t>(1, dimension / (amount <= 100 ? 2 : 4));
  }

 public:
  const Sampler size;
  GaussianBlur(const Sampler& full, float amount)
      : samples_(samples(amount)), size(reduce(full.width, amount), reduce(full.height, amount)) {}

  void apply(const Sampler& full, float amount, Output image, Output scratch) {
    const auto [small, large] = std::minmax(full.width, full.height);
    const float radius = std::max(float(small), large * .5f) * amount / 1000;
    convolve(image, scratch, false, radius * size.width / full.width);
    convolve(scratch, image, true, radius * size.height / full.height);
  }
};

}  // namespace qcut::transitions::ae
