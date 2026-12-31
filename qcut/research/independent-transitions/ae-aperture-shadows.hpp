#pragma once

#include "ae-archive.hpp"

namespace qcut::transitions::ae {

class ApertureShadows {
  std::array<float, 64> curve_{};
  std::vector<uint8_t> noise_;

 public:
  explicit ApertureShadows(MediaArchive& archive) {
    auto curve = archive.readTexture();
    auto noise = archive.readTexture();
    checkMedia(curve.frames.size() == 1 && curve.size.width == 64 && curve.size.height == 1 &&
               noise.frames.size() == 1 && noise.size.width == 256 && noise.size.height == 256);
    const auto pixels = archive.fetch(curve, 0);
    for (unsigned i = 0; i < curve_.size(); ++i) curve_[i] = pixels[4 * i];
    archive.fetch(noise, 0);
    noise_ = std::move(noise.pixels);
  }

  Color shade(const Sampler& image, float x, float y, Color color, float luma, float weight) const {
    const float repeat = 2.f / std::min(image.width, image.height);
    const auto tile = [](float n) { return 256 * (n - std::floor(n)); };
    const float grain = Sampler{256, 256}.sampleXY(noise_, tile(x * repeat), tile((image.height - y) * repeat))[0];
    const float gain = 1 - (.1f / 255) * luma * (1 - grain / 255) * weight;
    for (int c = 0; c < 3; ++c) {
      const float t = std::clamp(color[c] * (63.f / 255), 0.f, 63.f);
      const auto i = std::min(62, int(t));
      const float corrected = std::lerp(curve_[i], curve_[i + 1], t - i);
      color[c] = std::lerp(color[c], corrected, .5f * weight) * gain;
    }
    return color;
  }
};

}  // namespace qcut::transitions::ae
