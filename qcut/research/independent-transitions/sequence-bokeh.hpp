#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "sequence-gaussian.hpp"

namespace qcut::transitions {

class SequenceBokeh {
  using Texture = ae::MediaArchive::Texture;
  using Frame = std::vector<std::uint8_t>;
  struct Targets {
    Frame x, y;
  };
  Targets first_, second_;

  Pixels blur(const Sampler& image, Pixels src, Targets& dst, float radius) {
    dst.x.resize(src.size());
    dst.y.resize(src.size());
    for (float r : {radius, radius * .5f, radius * .25f, radius * .125f}) {
      SequenceGaussian::pass(image, src, dst.x, r, true);
      SequenceGaussian::pass(image, dst.x, dst.y, r, false);
      src = dst.y;
    }
    return src;
  }

 public:
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate, Pixels a, Pixels b,
              Output out, double p) {
    const double t = p * 36;
    const auto overlay = archive.fetch(plate, std::min(35, int(t)));
    const float span = std::max(float(image.width), image.height * .75f);
    const float opacity = std::clamp((13 - t) / 7, 0., 1.);
    if (opacity > 0) a = blur(image, a, first_, (1 - opacity) * 26);
    b = blur(image, b, second_, 26 * std::clamp((22 - t) / 16, 0., 1.));
    ae::parallelPass(image, out, [&](float x, float y, std::size_t k) {
      const auto light = plate.size.sample(overlay, (x - image.width * .5f) / span + .5f,
                                           (y - image.height * .5f) * .75f / span + .5f);
      auto base = ae::normal(readColor(b, k), readColor(a, k), opacity);
      for (int i = 0; i < 3; ++i) {
        const float c = base[3] > 0 ? base[i] / base[3] : 0;
        base[i] = c * 255 + (1 - c) * light[i];
      }
      base[3] = 255;
      return base;
    });
  }
};

}  // namespace qcut::transitions
