#pragma once
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions {
class HologramTone {
  using Buffer = std::vector<std::uint8_t>;
  Buffer mean_, tmp_;
  static float gray(const Color& c) { return .2126f * c[0] + .7152f * c[1] + .0722f * c[2]; }
  static void box(const Sampler& im, Pixels src, Output dst, bool vertical, bool energy = false) {
    const int extent = vertical ? im.height : im.width;
    const auto stride = vertical ? im.width * 4 : 4;
    ae::parallelPass(im, dst, [&](float x, float y, std::size_t i) {
      const int p = vertical ? int(y) : int(x);
      const auto start = i - p * stride;
      const int lo = std::max(0, p - 5), hi = std::min(extent - 1, p + 5);
      float sum = 0;
      // The first pass squares the neighbours but retains the raw centre tap.
      for (int j = lo; j <= hi; ++j) {
        const float sample = src[start + j * stride];
        sum += energy && j != p ? sample * sample / 255 : sample;
      }
      return Color{sum / (hi - lo + 1), 0, 0, 0};
    });
  }

 public:
  void apply(const Sampler& image, Pixels src, Output dst) {
    const Sampler small(std::max<std::size_t>(1, image.width / 10),
                        std::max<std::size_t>(1, image.height / 10));
    mean_.resize(small.width * small.height * 4);
    tmp_.resize(mean_.size());
    ae::parallelPass(small, mean_, [&](float x, float y, std::size_t) {
      const float l =
          std::nearbyint(gray(ae::texture(image, src, {x / small.width, y / small.height})));
      return Color{l, 0, 0, 0};
    });
    box(small, mean_, tmp_, false, true);
    box(small, tmp_, mean_, true);
    ae::parallelPass(small, mean_, [&](float x, float y, std::size_t i) {
      // Two scene nodes share a name. The first reads red from the graded image.
      // The final guide has an unbound image and contributes only its intercept.
      const float u = ae::texture(image, src, {x / small.width, y / small.height})[0] / 255.f;
      const float v = mean_[i] / 255.f - u * u;
      const float a = v / std::max(.0001f, v + .02f);
      return Color{255 * u * (1 - a), 0, 0, 0};
    });
    box(small, mean_, tmp_, false);
    box(small, tmp_, mean_, true);
    static const auto curve = [] {
      std::array<std::array<float, 2>, 256> table{};
      for (int i = 0; i < 256; ++i) {
        const float x = i / 510.f;
        const float low = .5f * std::pow(2 * x, std::exp2(.75f));
        const float high = 1 - std::pow(1 - x, std::exp2(1.5f));
        const float value = std::lerp(low, high, x);
        table[i] = {value * 510, x > 0 ? std::clamp(value / x, 1.f, 4.f) : 1};
      }
      return table;
    }();
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t i) {
      auto c = readColor(src, i);
      const auto guide = ae::texture(small, mean_, {x / image.width, y / image.height})[0];
      const int l = std::clamp(int(std::nearbyint(guide)), 0, 255);

      for (int j = 0; j < 3; ++j) c[j] = curve[l][0] + curve[l][1] * (c[j] - l);
      return c;
    });
  }
};
}  // namespace qcut::transitions
