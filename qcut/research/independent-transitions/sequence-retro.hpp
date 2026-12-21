#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-keyframes.hpp"
#include "ae-layers.hpp"
#include <numbers>

namespace qcut::transitions {

class SequenceRetro {
  using Texture = ae::MediaArchive::Texture;
  struct Layer {
    const Sampler* size;
    Pixels data;
    Color operator()(float u, float v) const {
      return data.empty() ? Color{} : size->sample(data, u, v);
    }
  };
  std::vector<std::uint8_t> held_, base_;
  static Color mapping(Color c, Layer lut, float amount) {
    float r = c[0] * 63 / (c[3] + .0255f);
    float g = c[1] * 63 / (c[3] + .0255f);
    float b = c[2] * 63 / (c[3] + .0255f);
    auto slice = [&](int level) {
      return lut.size->sampleXY(lut.data, (level % 8) * 64 + .5f + r, (level / 8) * 64 + .5f + g);
    };
    auto color = mixColor(slice(int(b)), slice(int(std::ceil(b))), b - int(b));
    for (int i = 0; i < 3; ++i)
      c[i] = std::lerp(c[i] / (c[3] + .0255f), color[i] / 255, amount) * c[3];
    return c;
  }
  static Color blend(Color c, Color layer, bool multiply = false, float opacity = 1) {
    for (int i = 0; i < 3; ++i) {
      float x = c[i] / (c[3] + .0255f), y = layer[i] * opacity / (layer[3] * opacity + .0255f);
      c[i] = std::lerp(x, multiply ? x * y : std::max(x, y), layer[3] * opacity / 255) * c[3];
    }
    return c;
  }

  static float ramp(double x, double start, double end) {
    return std::clamp((x - start) / (end - start), 0., 1.);
  }
  static float opacity(double t) {
    if (t < 21) return ramp(t, 17, 21);
    if (t < 39) {
      const double x = t < 24 ? (t - 21) / 3 : t < 36 ? (t - 24) / 12 : (t - 36) / 3;
      double lo = 0, hi = 1;
      for (int i = 0; i < 16; ++i) {
        double v = (lo + hi) / 2;
        if (ae::cubic(0, 1. / 6, 5. / 6, 1, v) > x)
          hi = v;
        else
          lo = v;
      }
      const double q = (lo + hi) / 2;
      if (t < 24) return ae::cubic(1, .906666667, .533333333, .8, q);
      if (t < 36) return ae::cubic(.8, .44, .44, .8, q);
      return ae::cubic(.8, .50166667, .74833333, .81, q);
    }
    return .81f - .525f * ramp(t, 39, 42) - .185f * ramp(t, 42, 44) - .1f * ramp(t, 44, 46);
  }
  static float snap(float x) { return std::nearbyint(x * 256) / 256; }
  static float mirror(float x) { return 1 - std::abs(1 - std::abs(x)); }

 public:
  // The standalone bridge supplies no matting manager. Its no-subject branch
  // freezes the outgoing frame and draws only the mirrored base sprite.
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& first,
              std::vector<Texture>& extra, Pixels a, Pixels b, Output out, double progress) {
    const double t = 17 + 33 * progress;
    const int frame = int(t);
    const float w = image.width, h = image.height;
    if (t < 20 || held_.empty()) held_.assign(a.begin(), a.end());
    const Pixels input = t < 40 ? Pixels(held_) : b;
    auto get = [&](Texture& plate, int index, bool enabled = true) {
      return Layer{&plate.size, enabled ? archive.fetch(plate, index) : Pixels{}};
    };
    const auto tone = get(extra[9], 0), flash = get(extra[10], 0), light = get(extra[11], 0);
    const auto dust = get(first, (frame - 17) % 16, t < 45);
    const auto glow = get(extra[0], frame - 21, t >= 21 && t < 42);
    const auto film = get(extra[1], frame - 21, t >= 21 && t < 32);
    const auto leak = get(extra[2], frame - 17, t < 41);
    const int layout = (w / h < .65625f) ? 0 : (w / h < .875f) ? 1 : 2;
    const int strip = frame < 28 ? 0 : frame < 34 ? 1 : 2;
    const bool labels = t >= 23 && t < 40;
    auto upper = get(extra[3 + layout * 2], strip, labels),
         lower = get(extra[4 + layout * 2], strip, labels);
    const float topHeight = w * (layout == 0 ? 46.f / 564 : layout == 1 ? 50.f / 751 : 77.f / 800);
    const float botHeight = w * (layout == 0 ? 47.f / 564 : layout == 1 ? 52.f / 751 : 93.f / 800);
    const float alpha = 1 - .9f * ramp(t, 42, 44) - .1f * ramp(t, 44, 46), color = opacity(t);
    const float gain =
        ramp(t, 34, 37) - .715f * ramp(t, 39, 42) - .185f * ramp(t, 42, 44) - .1f * ramp(t, 44, 46);
    const float tilt = (frame < 27 ? 5.f : frame < 35 ? 6.f : -2.3f) * std::numbers::pi_v<float> / 180;
    const float sine = std::sin(tilt) / 1.24f, cosine = std::cos(tilt) / 1.24f;
    base_.resize(a.size());
    ae::parallelPass(image, base_, [&](float x, float y, std::size_t k) {
      Color c;
      if (labels) {
        float u = x - .351f * w, v = .5f * h - y;
        c = ae::quantize(image.sampleXY(input, snap(mirror(.5f + (cosine * u - sine * v) / w) * w),
                                        snap(mirror(.5f - (sine * u + cosine * v) / h) * h)));
      } else
        c = readColor(input, k);
      auto grade = c;
      for (int i = 0; i < 3; ++i)
        grade[i] = c[3] * std::pow(c[i] / (c[3] + .0255f) * 255 / 406, 1 / 1.49f);
      return mapping(blend(c, ae::quantize(grade), false, alpha), tone, color);
    });
    const float span = std::max(w, h);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t k) {
      auto c = readColor(base_, k);
      if (frame == 21 || frame == 39) {
        constexpr float weight[] = {.15317033f, .14489292f, .12264921f, .0929025f, .0629702f};
        for (auto& v : c) v *= weight[0];
        for (int j = 1; j <= 4; ++j) {
          const float dx = j * .0025f * std::min(w, h);
          auto left = image.sampleXY(base_, x - dx, y), right = image.sampleXY(base_, x + dx, y);
          for (int i = 0; i < 4; ++i) c[i] += weight[j] * (left[i] + right[i]);
        }
        c = ae::quantize(c);
      }
      float u = .5f + (x - w * .5f) / span, v = .5f + (y - h * .5f) / span;
      c = blend(c, dust(u, v), true);
      c = blend(c, glow(u, v));
      c = ae::normal(c, film(u, v));
      c = ae::normal(c, leak(u, v));
      c = mapping(ae::quantize(c), light, gain);
      c = mapping(c, flash, frame >= 19 && frame < 21 ? 1 : 0);
      if (labels && y < topHeight) c = ae::normal(c, upper(x / w, y / topHeight));
      if (labels && h - y < botHeight) c = ae::normal(c, lower(x / w, 1 - (h - y) / botHeight));
      return c;
    });
  }
};
}  // namespace qcut::transitions
