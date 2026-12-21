#pragma once

#include "ae-animated-value.hpp"
#include "ae-blend.hpp"

namespace qcut::transitions::ae {

class LightGrade {
  static constexpr int side = 17;
  AnimatedValue opacity_;
  float amount_;
  std::array<float, 256> contrast_;
  std::vector<std::uint8_t> table_;

 public:
  // Match the sigmoid to both endpoints while preserving its slope at the pivot.
  static float adjust(float x, float gain, float pivot) {
    if (gain <= 1) return pivot + (x - pivot) * gain;
    const float k = std::exp(8.33f*gain - 12.16f) + 5.82f*gain - 1.72f;
    const auto sigmoid = [&](float v) { return .5f * std::tanh(.5f*k*(v-pivot)); };
    const float limit = x <= pivot ? 0 : 1;
    const float y = sigmoid(x), end = sigmoid(limit);
    const float fraction = y / end;
    return pivot + y + (limit - pivot - end)*fraction*fraction*fraction*fraction;
  }

  void read(MediaArchive& archive) {
    float gain, pivot;
    archive.record(amount_, gain, pivot);
    checkMedia(amount_ >= 0 && amount_ <= 1 && gain >= 0 && gain <= 2 &&
               pivot >= .01f && pivot <= .99f);
    for (int i = 0; i < 256; ++i) contrast_[i] = 255 * adjust(i/255.f, gain, pivot);
    opacity_.read(archive, 0, 1);
    auto texture = archive.readTexture();
    checkMedia(texture.size.width == side*side && texture.size.height == side && texture.frames.size() == 1);
    archive.fetch(texture, 0);
    table_ = std::move(texture.pixels);
  }

  void draw(const Sampler& image, Pixels input, Output out, double t) const {
    const Sampler cube(side*side, side);
    const float opacity = opacity_.at(t);
    parallelPass(image, out, [&](float, float, std::size_t i) {
      auto base = readColor(input, i);
      const float z = base[2] * (side-1) / 255;
      const float x = base[0] * (side-1) / 255 + .5f;
      const float y = base[1] * (side-1) / 255 + .5f;
      const auto low = cube.sampleXY(table_, std::floor(z)*side+x, y);
      const auto high = cube.sampleXY(table_, std::ceil(z)*side+x, y);
      auto result = mixColor(base, mixColor(low, high, z-std::floor(z)), amount_);
      for (int c = 0; c < 3; ++c) {
        const int value = std::clamp(int(std::nearbyint(result[c])), 0, 255);
        result[c] = std::clamp(std::nearbyint(contrast_[value]), 0.f, 255.f);
      }
      result[3] = base[3];
      return composite(base, result, opacity, BlendMode::Interpolate);
    });
  }
};

}  // namespace qcut::transitions::ae
