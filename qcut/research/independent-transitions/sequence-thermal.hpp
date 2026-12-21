#pragma once

#include "ae-archive.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions {

class Thermal {
  using Texture = ae::MediaArchive::Texture;
  using Buffer = std::vector<std::uint8_t>;
  struct Layout { double ratio; unsigned width, height; };
  static constexpr Layout layouts[] = {{1, 703, 21}, {.75, 703, 21}, {1.3333, 943, 23},
                                        {.5625, 703, 21}, {1.77777, 1225, 23}};
  Texture scale_;
  std::vector<Texture> labels_;
  Buffer base_, ping_, pong_;

  static float luma(Color c) {
    return (.2989f * c[0] + .587f * c[1] + .114f * c[2]) / 255;
  }

  static void spread(const Sampler& input, Pixels pixels, const Sampler& output, Output dst, bool horizontal) {
    constexpr float weights[] = {20, 19, 17, 15, 13, 11, 8, 5, 2};
    const float dx = horizontal ? 1.75f / output.width : 0;
    const float dy = horizontal ? 0 : 1.75f / output.height;
    ae::parallelPass(output, dst, [&](float x, float y, std::size_t) {
      const float u = x / output.width, v = y / output.height;
      Color sum{};
      for (int i = -8; i <= 8; ++i) {
        const auto tap = ae::texture(input, pixels, {u + i * dx, v + i * dy});
        for (int k = 0; k < 4; ++k) sum[k] += weights[std::abs(i)] * tap[k];
      }
      for (auto& c : sum) c /= 200;
      return sum;
    });
  }

  void palette(const Sampler& image, Output out, Texture& lut, float amount) {
    const Sampler low(std::max(1, int(image.width * .7)), std::max(1, int(image.height * .7)));
    ping_.resize(low.width * low.height * 4);
    pong_.resize(ping_.size());
    spread(image, base_, low, ping_, false);
    spread(low, ping_, low, pong_, true);
    spread(low, pong_, low, ping_, false);
    spread(low, ping_, low, pong_, true);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      auto sample = ae::texture(low, pong_, {x / image.width, y / image.height});
      return mixColor(readColor(base_, i), ae::texture(lut.size, lut.pixels, {luma(sample), .5f}), amount);
    });
  }

  static Color mark(Color base, Texture& plate, ae::UV uv, float fade) {
    if (uv.u < 0 || uv.v < 0 || uv.u > 1 || uv.v > 1) return base;
    auto ink = ae::texture(plate.size, plate.pixels, uv);
    for (auto& c : ink) c *= fade;
    // The authored pass fades RGBA, then interpolates all four channels by the faded alpha.
    return mixColor(base, ink, ink[3] / 255);
  }

  Texture& label(double ratio) {
    std::size_t best = 0;
    for (std::size_t i = 1; i < std::size(layouts); ++i)
      if (std::abs(ratio - layouts[i].ratio) < std::abs(ratio - layouts[best].ratio)) best = i;
    return labels_[best];
  }

 public:
  Thermal(ae::MediaArchive& archive, const Texture& lut) : scale_(archive.readTexture()) {
    ae::checkMedia(lut.size.width == 2000 && lut.size.height == 1 &&
                   scale_.size.width == 31 && scale_.size.height == 445 && scale_.frames.size() == 1);
    for (const auto layout : layouts) {
      const auto& plate = labels_.emplace_back(archive.readTexture());
      ae::checkMedia(plate.size.width == layout.width && plate.size.height == layout.height &&
                     plate.frames.size() == 2);
    }
  }

  void render(const Sampler& image, ae::MediaArchive& archive, Texture& lut, Pixels a,
              Pixels b, Output out, double progress) {
    const float change = std::clamp((progress - .7) / .15, 0., 1.);
    base_.resize(out.size());
    ae::parallelPass(image, base_, [&](float, float, std::size_t i) {
      const auto from = readColor(a, i), to = readColor(b, i);
      auto selected = luma(from) <= change ? to : from;
      const auto alpha = std::lerp(from[3], to[3], change) / 255;
      for (auto& c : selected) c *= alpha;
      return selected;
    });
    if (progress > .55) {
      archive.fetch(lut, 0);
      const float amount = std::min({1., (progress - .55) / .15, (1 - progress) / .15});
      palette(image, out, lut, amount);
      return;
    }
    const double aspect = double(image.width) / image.height;
    auto& strip = label(aspect);
    archive.fetch(scale_, 0);
    archive.fetch(strip, progress * 48 < .55 ? 0 : 1);
    const float fade = std::min(1., (.55 - progress) * 10);
    const float height = aspect * strip.size.height / strip.size.width;
    const float width = 31.f / (445 * aspect);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float u = x / image.width, v = y / image.height;
      auto c = mark(readColor(base_, i), scale_, {.5f + (u - .95f) / (width * .4f),
                                                 .5f + (v - .5f) / .4f}, fade);
      return mark(c, strip, {.5f + (u - .5f) / .95f, (v - .991f + height) / (.95f * height)}, fade);
    });
  }
};
}  // namespace qcut::transitions
