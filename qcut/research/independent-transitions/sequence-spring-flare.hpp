#pragma once

#include "ae-archive.hpp"
#include "sequence-gaussian.hpp"
#include "sequence-pipeline.hpp"
#include "spring-light.hpp"
#include <optional>

namespace qcut::transitions {
class SpringFlare {
  using Texture = ae::MediaArchive::Texture;
  Texture sparks_;
  std::optional<Texture> tint_;
  SpringLight light_;
  std::vector<std::uint8_t> frame_, scratch_;

 public:
  SpringFlare(ae::MediaArchive& archive, const Texture& bloom) : sparks_(archive.readTexture()) {
    ae::checkMedia(bloom.frames.size() == 53 && bloom.size.width == 500 &&
                   bloom.size.height == 500 && sparks_.frames.size() == 54 &&
                   sparks_.size.width == 450 && sparks_.size.height == 450);
    if (archive.hasNextTexture()) {
      tint_.emplace(archive.readTexture());
      ae::checkMedia(tint_->size.width == 564 && tint_->size.height == 564 &&
                     tint_->frames.size() == 1);
    }
  }
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& bloom, Pixels a, Pixels b,
              Output out, double p) {
    const int k = int(54 * p + .001);
    const auto plate = archive.fetch(bloom, std::min(52, k)),
               particle = archive.fetch(sparks_, std::min(53, k));
    const float cross = smoothStep(.4f, .6f, p);
    const float size = std::max(image.width, image.height);
    frame_.resize(out.size());
    ae::parallelPass(image, frame_, [&](float, float, std::size_t i) {
      return mixColor(readColor(a, i), readColor(b, i), cross);
    });
    const float pulse = 1 - std::abs(2 * p - 1);
    const float radius =
        std::max(0.f, pulse - .75f) * 11.25f * std::min(image.width, image.height) / 720;
    if (radius > 0) {
      scratch_.resize(out.size());
      SequenceGaussian::spread(image, frame_, image, scratch_, radius, true);
      SequenceGaussian::spread(image, scratch_, image, frame_, radius, false);
    }
    light_.render(image, frame_, a, b, p, pulse, tint_ ? archive.fetch(*tint_, 0) : Pixels{});
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      auto c = readColor(frame_, i);

      const ae::UV uv{.5f + (x - .5f * image.width) / size, .5f + (y - .5f * image.height) / size};
      const auto f = sequence::sample(bloom.size, plate, uv),
                 s = sequence::sample(sparks_.size, particle, uv);
      for (int j = 0; j < 3; ++j) c[j] += s[j] * (1 - c[j] / 255) + f[j];
      return c;
    });
  }
};
}  // namespace qcut::transitions
