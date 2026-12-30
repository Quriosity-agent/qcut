#pragma once

#include "ae-blend.hpp"
#include "ae-keyframes.hpp"
#include "ae-streak-filter.hpp"

namespace qcut::transitions {

class WaveSlide {
  Sampler image_;
  AEInputs inputs_;
  std::vector<std::uint8_t> layer_, base_, warp_, reduced_, blurred_;

  // RGBA8 fetch: the texture unit snaps the coordinate, then the store rounds.
  static Color fetch(const Sampler& size, Pixels data, float u, float v) {
    return ae::samplePlate(size, data, {u, v});
  }

  // Horizontal blur in one draw: every output pixel taps the reduced texture directly.
  // Convolving at the reduced size and enlarging that would round to RGBA8 once too often.
  void blur(Pixels src, Output dst, float amount) {
    const Sampler size = ae::GaussianBlur(image_, amount, true).size;
    ae::parallelPass(size, reduced_, [&](float x, float y, std::size_t) {
      return fetch(image_, src, x / size.width, y / size.height);
    });
    ae::streakFilter(image_, size, reduced_, image_, dst, amount, false);
  }

 public:
  WaveSlide(std::size_t width, std::size_t height) : image_(width, height),
      layer_(4 * width * height), base_(layer_.size()), warp_(layer_.size()),
      reduced_(layer_.size()), blurred_(layer_.size()) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) {
      std::fill(base_.begin(), base_.end(), 0);
      std::fill(warp_.begin(), warp_.end(), 0);
      return;
    }
    inputs_.prepare(a, b);
    const double t = progress * 2;
    const bool second = t >= 1;
    const double z = second ? std::min(1., (t - 1) / .96) : t;
    const float phase = second ? 1 - ae::Easing{.0001, 0, 0, 1}.sample(z)
                               : ae::Easing{1, 0, .9999, 1}.sample(z);
    const float shift = (second ? -488.f : 749.f) * phase / 1080;
    const float bend = .75f * phase;
    const float base = 1 / std::max(.0001f, bend) - 1;
    const float angle = std::atan2(1.f, base);
    const float radius = std::hypot(1.f, base);
    Pixels src = second ? b : a;
    struct Row { float arc, source; };
    std::vector<Row> rows(image_.height);
    for (std::size_t y = 0; y < image_.height; ++y) {
      const float v = (y + .5f) / image_.height;
      const float vy = v * 2 - 1;
      const float arc = .5f * (std::sqrt(radius * radius - vy * vy) - base);
      const float sy = bend >= .0001f ? .5f + .5f * std::asin(vy / radius) / angle : v;
      rows[y] = {second ? -arc : arc, sy};
    }
    ae::parallelPass(image_, blurred_, [&](float x, float y, std::size_t) {
      const auto [arc, sy] = rows[std::size_t(y)];
      const float pos = x / image_.width - arc;
      if (pos < 0 || pos > 1) return Color{};
      return fetch(image_, src, pos, sy);
    });
    ae::parallelPass(image_, layer_, [&](float x, float y, std::size_t offset) {
      const float u = x / image_.width - shift, v = y / image_.height;
      Color backdrop = readColor(base_, offset), top = readColor(warp_, offset);
      Color flat = fetch(image_, src, 1 - std::abs(1 - std::abs(u)), v);
      Color warped = u >= 0 && u <= 1 ? fetch(image_, blurred_, u, v) : Color{};
      if (!second) {
        storeColor(base_, offset, flat);
        storeColor(warp_, offset, warped);
        backdrop = ae::quantize(flat);
        top = ae::quantize(warped);
      } else {
        // At the cut the incoming warp is live, but the outgoing precomp is still held.
        backdrop = t == 1 ? ae::normal(flat, ae::quantize(ae::normal(backdrop, top)))
                          : ae::normal(backdrop, flat);
        backdrop = ae::quantize(backdrop);
        top = ae::quantize(warped);
      }
      return ae::normal(backdrop, top);
    });
    const float amount = 200 * (second ? 1 - ae::Easing{.189394011, 0, .512557016, 1}.sample(z)
                                       : ae::Easing{.637608932, 0, .79825653, 1}.sample(z));
    blur(layer_, blurred_, amount);
    // Handles are exported with nine decimals; exact thirds flip the bisection when t is dyadic.
    const float f = second ? 1 : ae::Easing{.333333333, 0, .666666667, 1}.sample(t);
    const float center = .986111111f - 1.02962963f * f;
    const float stretch = 34 * (1 - f) * image_.width / std::hypot(image_.width, image_.height);
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t) {
      const float d = x / image_.width - center;
      const float u = center + d / (1 + stretch * std::max(0.f, d));
      return fetch(image_, blurred_, u, y / image_.height);
    });
  }
};

}  // namespace qcut::transitions
