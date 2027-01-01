#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-transform.hpp"
#include "sequence-gaussian.hpp"

namespace qcut::transitions {

class CameraFlash {
  using Texture = ae::MediaArchive::Texture;
  struct Dial { int width, height, x, y; };
  static constexpr Dial dials[] = {{720,1280,592,1119}, {720,960,589,798}, {720,720,590,581},
                                   {960,720,801,582}, {1280,720,1117,580}};
  Texture focus_;
  std::vector<Texture> borders_;
  std::vector<std::uint8_t> buffer_, blurred_;

  Pixels defocus(const Sampler& image, Pixels source, float frame) {
    const float radius = 3.95f * std::min((frame - 6) / 2, 9 - frame);
    if (radius <= 0) return source;
    buffer_.resize(source.size());
    blurred_.resize(source.size());
    for (const float amount : {radius, radius / 2}) {
      SequenceGaussian::pass(image, source, buffer_, amount, true, SequenceGaussian::Mode::ClampReplace);
      SequenceGaussian::pass(image, buffer_, blurred_, amount, false, SequenceGaussian::Mode::ClampReplace);
      source = blurred_;
    }
    return source;
  }

  static std::size_t layout(double aspect) {
    const auto ratio = [](Dial dial) { return double(dial.width) / dial.height; };
    std::size_t i = 0;
    while (i + 1 < std::size(dials) && aspect >= (ratio(dials[i]) + ratio(dials[i + 1])) * .5) ++i;
    return i;
  }

 public:
  CameraFlash(ae::MediaArchive& archive, const Texture& icon) : focus_(archive.readTexture()) {
    ae::checkMedia(icon.size.width == 45 && icon.size.height == 45 &&
                   focus_.size.width == 720 && focus_.size.height == 720 && focus_.frames.size() == 40);
    for (auto d : dials) {
      const auto& layer = borders_.emplace_back(archive.readTexture());
      ae::checkMedia(layer.frames.size() == 1 && int(layer.size.width) == d.width &&
                     int(layer.size.height) == d.height);
    }
  }

  void render(const Sampler& image, ae::MediaArchive& archive, Texture& icon, Pixels a,
              Pixels b, Output out, double progress) {
    const double time = std::min(progress * 40, 39.99);
    const float frame = time;
    const float opacity = std::min({1.f, frame * .2f, (40 - frame) / 7.5f});
    const float flash = std::max(0.f, std::min((frame - 25) * .5f, (35 - frame) * .125f));
    const float gain = std::exp2(8 * smoothStep(0, 1, flash));
    const Pixels scene = defocus(image, time < 27 ? a : b, frame);
    const float width = image.width, height = image.height;
    const auto index = layout(double(image.width) / image.height);
    auto& border = borders_[index];
    const auto dial = dials[index];
    const float fit = std::min(width / dial.width, height / dial.height);
    const float left = width * .5f + (dial.x - dial.width * .5f) * fit;
    const float top = height * .5f + (dial.y - dial.height * .5f) * fit;
    // The shader scales the anchor by reciprocal dimensions before the
    // subtraction. Direct division shifts inclusive half-pixel edges.
    const ae::UV anchor{left * (1.f / width), top * (1.f / height)};
    const ae::UV scale{width / (45 * fit), height / (45 * fit)};
    archive.fetch(focus_, int(time));
    archive.fetch(border, 0);
    archive.fetch(icon, 0);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const ae::UV uv{x / width, y / height};
      auto color = readColor(scene, i);
      for (int k = 0; k < 3; ++k) color[k] *= gain;
      for (float& c : color) c += flash * 255;
      const ae::UV focus{.5f + (uv.u - .5f) * dial.width / dial.height, uv.v};
      if (focus.u >= 0 && focus.u <= 1)
        color = ae::normal(color, ae::texture(focus_.size, focus_.pixels, focus), opacity);
      // The standalone bridge has no face detector. Use the landscape indicator.
      const ae::UV badge{(uv.u - anchor.u) * scale.u, (uv.v - anchor.v) * scale.v};
      if (badge.u >= 0 && badge.u <= 1 && badge.v >= 0 && badge.v <= 1)
        color = ae::normal(color, ae::texture(icon.size, icon.pixels, badge), opacity);
      return ae::normal(color, ae::texture(border.size, border.pixels, uv), opacity);
    });
  }
};

}  // namespace qcut::transitions
