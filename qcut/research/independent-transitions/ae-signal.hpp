#pragma once

#include "ae-animated-value.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

class SignalFilter {
  AnimatedValue amount_;
  std::vector<std::uint8_t> table_;

  Color grade(Color color, float amount) const {
    if (amount == 0) return color;
    const float z = color[2] * (63.f / 255);
    const int low = int(z);
    const auto slice = [&](int index) {
      const float x = 64 * (index % 8) + .5f + color[0] * (63.f / 255);
      const float y = 64 * (index / 8) + .5f + color[1] * (63.f / 255);
      return texture(Sampler(512, 512), table_, {x / 512, y / 512});
    };
    const auto mapped = mixColor(slice(low), slice(std::min(63, low + 1)), z - low);
    for (int c = 0; c < 3; ++c)
      color[c] = std::min(color[3], std::lerp(color[c], mapped[c], amount));
    return color;
  }

 public:
  void read(MediaArchive& archive) {
    amount_.read(archive, 0, 1);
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
    parallelPass(half, scratch, [&](float x, float y, std::size_t) {
      return grade(texture(image, src, {x / half.width, y / half.height}), amount);
    });
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      auto color = texture(half, scratch, {x / image.width, y / image.height});
      for (auto& v : color) v = std::floor(v + (v < 128 ? 17.f : 15.f) / 32);
      return color;
    });
  }
};

}  // namespace qcut::transitions::ae
