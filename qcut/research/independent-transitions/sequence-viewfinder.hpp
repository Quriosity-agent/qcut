#pragma once

#include "ae-archive.hpp"
#include "sequence-gaussian.hpp"

namespace qcut::transitions {

class Viewfinder {
  using Texture = ae::MediaArchive::Texture;
  std::vector<Texture> detail_;
  std::vector<std::uint8_t> work_, filtered_;

  static float radius(float frame) {
    if (frame < 1) return 0;
    if (frame < 2) return 4 * (frame - 1);
    if (frame < 4) return 2 * (4 - frame);
    if (frame < 7) return 0;
    if (frame < 8) return 4 * (frame - 7);
    return std::min(4.f, 18 - frame);
  }

  Pixels defocus(const Sampler& image, Pixels input, float amount) {
    if (amount <= 0) return input;
    work_.resize(input.size());
    filtered_.resize(input.size());
    for (float step : {amount, amount * .5f}) {
      SequenceGaussian::pass(image, input, work_, step, true, SequenceGaussian::Mode::ClampReplace);
      SequenceGaussian::pass(image, work_, filtered_, step, false, SequenceGaussian::Mode::ClampReplace);
      input = filtered_;
    }
    return input;
  }

  struct Dial {
    float insetX, insetY, zoom;
    bool rotate;
    int focus, line, tick;
  };

  static Dial layout(double aspect) {
    constexpr double ratios[] = {1 / 1.85, 9. / 16, .75, 1, 4. / 3, 16. / 9, 1.85};
    constexpr Dial layouts[] = {
        {.02f, .08f, 1.f, false, 1, 2, 3},
        {.12f, .09f, 1.f, false, 1, 2, 3},
        {.12f, .10f, .7f, false, 1, 4, 5},
        {.13f, .13f, .88f, true, 0, 2, 2},
        {.10f, .12f, .7f, true, 1, 4, 5},
        {.09f, .12f, 1.f, true, 1, 2, 3},
        {.08f, .02f, 1.f, true, 1, 2, 3},
    };
    int index = 0;
    while (index < 6 && aspect * 2 >= ratios[index] + ratios[index + 1]) ++index;
    return layouts[index];
  }

  struct Reticle {
    const Texture& image;
    float x, y, ux, uy, vx, vy;

    Reticle(const Texture& plate, float cx, float cy, float scale, int turns, float w, float h)
        : image(plate), x(cx), y(cy) {
      constexpr int cosines[] = {1, 0, -1, 0};
      const float c = cosines[turns % 4], s = cosines[(turns + 3) % 4];
      ux = c * w / scale;
      uy = s * w / scale;
      vx = -s * h / scale;
      vy = c * h / scale;
    }

    void add(Color& color, float u, float v) const {
      const float px = (u - x) * ux + (v - y) * uy + .5f * image.size.width;
      const float py = (u - x) * vx + (v - y) * vy + .5f * image.size.height;
      const Color c = image.size.sampleXY(image.pixels, px, py);
      for (int k = 0; k < 4; ++k) color[k] += c[k];
    }
  };

 public:
  explicit Viewfinder(ae::MediaArchive& archive) {
    for (int j = 0; j < 6; ++j) {
      const auto& plate = detail_.emplace_back(archive.readTexture());
      ae::checkMedia(plate.frames.size() == 1 && plate.size.width <= 256 && plate.size.height <= 256);
    }
  }

  void render(const Sampler& image, ae::MediaArchive& archive, Texture& shutter, Pixels a,
              Pixels b, Output out, double p) {
    const float w = image.width, h = image.height, side = std::min(w, h);
    const auto dial = layout(double(image.width) / image.height);
    const float amount = std::min(1., std::min(p, 1 - p) * 4.5);
    const float x = std::lerp(-.1f, dial.insetX, amount), y = std::lerp(-.1f, dial.insetY, amount);
    const float ascent = std::min(1., std::abs(p - .5) * 18 / 7);
    const float r = 1 - ascent;
    const float diameter = std::hypot(w, h) * (1 - r * r * r) * (720.f / 660);
    const float spacing = side * .018f / 13;
    auto& focus = detail_[dial.focus];
    auto& line = detail_[dial.line];
    auto& tick = detail_[dial.tick];
    for (auto* t : {&focus, &line, &tick, &shutter}) archive.fetch(*t, 0);
    const float scale = .24f * side * dial.zoom * (.65f + .35f * amount) / focus.size.height;
    const int rot = dial.rotate ? 1 : 0;
    const float aX = dial.rotate ? .5f : x, aY = dial.rotate ? y : .5f;
    const float bX = dial.rotate ? x : .5f, bY = dial.rotate ? .5f : y;
    const Reticle marks[] = {
        {focus, .5f, .5f, scale, rot + 1, h, w},
        {line, aX, aY, spacing, rot + 3, h, w},
        {line, 1 - aX, 1 - aY, spacing, rot + 1, h, w},
        {tick, bX, bY, spacing, rot, w, h},
        {tick, 1 - bX, 1 - bY, spacing, rot + 2, w, h},
    };
    const Pixels video = defocus(image, p < .5 ? a : b, radius(p * 18));
    ae::parallelPass(image, out, [&](float px, float py, std::size_t i) {
      const float u = px / w, v = 1 - py / h;
      Color matte = diameter > 0 ? shutter.size.sample(shutter.pixels, .5f + (px - w * .5f) / diameter,
                                                       .5f - (py - h * .5f) / diameter)
                                 : Color{0, 0, 0, 255};
      for (const auto& mark : marks) mark.add(matte, u, v);
      // Native marks contribute premultiplied ink, then the summed matte controls the mix.
      auto color = mixColor(readColor(video, i), matte, amount * matte[3] / 255);
      color[3] = 255;
      return color;
    });
  }
};

}  // namespace qcut::transitions
