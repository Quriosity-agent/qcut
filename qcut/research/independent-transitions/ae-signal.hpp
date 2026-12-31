#pragma once

#include <optional>

#include "ae-analog.hpp"
#include "ae-animated-value.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::ae {

class SignalFilter {
  AnimatedValue amount_;
  mutable std::optional<AnalogSignal> effect_;
  std::vector<std::uint8_t> table_;

  // A half-step toward mid-gray before edge selection can change the winning fringe.
  static Color quantizedSample(const Sampler& input, Pixels src, float x, float y, const Sampler& out) {
    auto color = AnalogSignal::sample(input, src, x * input.width / out.width, y * input.height / out.height);
    for (auto& c : color) c = std::floor(c + (c < 128 ? 17.f : 15.f) / 32);
    return color;
  }

  Color grade(Color color, float amount) const {
    if (amount == 0) return color;
    const float z = color[2] * (63.f / 255);
    const int low = int(z);
    const auto slice = [&](int index) {
      const float x = 64 * (index % 8) + .5f + color[0] * (63.f / 255);
      const float y = 64 * (index / 8) + .5f + color[1] * (63.f / 255);
      return rgba8::sampleBytesXY(Sampler(512, 512), table_, x, y);
    };
    const auto mapped = mixColor(slice(low), slice(std::min(63, low + 1)), z - low);
    // The analog path clamps RGB to alpha only after its final dispersion pass.
    for (int c = 0; c < 3; ++c)
      color[c] = std::min(effect_ ? 255.f : color[3], std::lerp(color[c], mapped[c], amount));
    return color;
  }

 public:
  void read(MediaArchive& archive, std::string_view mode) {
    const bool analog = mode != "signal-filter";
    amount_.read(archive, 0, analog ? 1.2 : 1);
    if (analog) {
      effect_.emplace().read(archive);
      if (mode == "hue-signal") effect_->hueNoise.read(archive, 0, 1);
    }
    auto texture = archive.readTexture();
    checkMedia(texture.size.width == 512 && texture.size.height == 512 && texture.frames.size() == 1);
    archive.fetch(texture, 0);
    table_ = std::move(texture.pixels);
  }

  void draw(const Sampler& image, Pixels src, Output out, double time,
            std::vector<std::uint8_t>& scratch) const {
    const float amount = amount_.at(time);
    // The signal stage keeps its half-size render target even with zero LUT gain.
    const Sampler half(std::max<std::size_t>(1, image.width / 2),
                       std::max<std::size_t>(1, image.height / 2));
    scratch.resize(half.width * half.height * 4);
    const float quality = effect_ ? effect_->quality.at(time) : 0;
    parallelPass(half, scratch, [&](float x, float y, std::size_t) {
      if (quality > 0)
        return grade(effect_->pregrade(image, src, x * image.width / half.width,
                                       y * image.height / half.height, quality), amount);
      if (effect_ && amount == 0) return quantizedSample(image, src, x, y, half);
      return grade(texture(image, src, {x / half.width, y / half.height}), amount);
    });
    if (effect_) effect_->run(half, scratch, time);
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      if (effect_) return quantizedSample(half, scratch, x, y, image);
      auto color = texture(half, scratch, {x / image.width, y / image.height});
      for (auto& v : color) v = std::floor(v + (v < 128 ? 17.f : 15.f) / 32);
      return color;
    });
  }
};

}  // namespace qcut::transitions::ae
