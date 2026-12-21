#pragma once
#include "ae-keyframes.hpp"
#include "ae-turbulence.hpp"
#include "ae-deep-glow.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions {
class CardTrailNoise {
  ae::DeepGlow halo_;
  std::vector<std::uint8_t> noise_;
  static constexpr ae::Easing linear{.166666667, .166666667, .833333333, .833333333};

  static Color hue(double t) {
    constexpr double times[]{0, .2, .44, .68, .92, 1.12, 1.36, 1.6, 1.8, 2};
    constexpr Color palette[]{{255, 0, 0},  {255, 0, 0},   {255, 78, 0}, {255, 204, 0},
                              {48, 255, 0}, {0, 114, 255}, {30, 0, 255}, {204, 0, 255},
                              {255, 0, 0},  {255, 0, 0}};
    const auto at =
        std::clamp<int>(std::upper_bound(std::begin(times), std::end(times), t) - times - 1, 0, 8);
    float f = linear.sample((t - times[at]) / (times[at + 1] - times[at]));
    return mixColor(palette[at], palette[at + 1], f);
  }
  static float frac(float x) { return x - std::floor(x); }
  static ae::UV gradient(float x, float y) {
    const float t = ae::Turbulence::phaseSeed(x, y);
    auto grad = [&](float f) {
      const auto [u, v] = ae::Turbulence::hash(x, y, f, 15.434f);
      const float q = u + (v + .523f);
      return ae::UV{frac(std::fma(q, v, t)), frac(std::fma(q, u, t))};
    };
    auto a = grad(34.532f + .3973f), b = grad((34.532f + 4.412f) + .3973f);
    return {2 * std::lerp(a.u, b.u, t) - 1, 2 * std::lerp(a.v, b.v, t) - 1};
  }
  static float value(float x, float y) {
    const float u = frac(x), v = frac(y), xx = std::floor(x), yy = std::floor(y);
    auto dot = [&](float dx, float dy) {
      const auto d = gradient(xx + dx, yy + dy);
      return d.u * (u - dx) + d.v * (v - dy);
    };
    const float f = smoothStep(0, 1, u);
    return std::lerp(std::lerp(dot(0, 0), dot(1, 0), f), std::lerp(dot(0, 1), dot(1, 1), f),
                     smoothStep(0, 1, v));
  }

 public:
  void draw(const Sampler& image, Output dst, double t) {
    const float offset = 5 - 4.1 * linear.sample(t * .5);
    const Sampler field(std::max<std::size_t>(1, image.width / 4),
                        std::max<std::size_t>(1, image.height / 4));
    noise_.resize(4 * field.width * field.height);
    const float ax = 720.f * field.width / std::min(field.width, field.height);
    const float ay = 720.f * field.height / std::min(field.width, field.height);
    ae::parallelPass(field, noise_, [&](float x, float y, std::size_t) {
      float u = x / field.width * 2 - 10, v = (1 - y / field.height - offset) / 8 - 10;
      float total = 0, w = 1, norm = 0;
      for (int i = 0; i < 10; i++) {
        total += w * value(u * ax / 100, v * ay / 100);
        norm += w;
        w *= .7f;
        u *= 1 / .7f;
        v = (v - 1 / ay) * (1 / .7f);
      }
      const float shade = 255 * (.5f + 11 * (total / norm * .5f - .07f));
      return Color{shade, shade, shade, 255};
    });
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t) {
      // The wipe samples the upscaled noise after an RGBA8 resolve.
      auto c = ae::texture(field, noise_, {x / image.width, y / image.height});
      for (auto& value : c) value = std::floor(value + (value < 128 ? 17.f : 15.f) / 32);
      const float visibility = smoothStep(.1f, .3f, y / image.height);
      for (auto& v : c) v *= visibility;
      return c;
    });

    const auto tint = hue(t);
    const auto light = halo_.threePass(image, dst);
    ae::parallelPass(image, dst, [&](float, float, std::size_t i) {
      auto glow = readColor(light, i), base = readColor(dst, i);
      for (int k = 0; k < 3; k++) {
        const float a = glow[k], b = tint[k];
        glow[k] = a < 127.5f ? 2 * a * b / 255 : 255 - 2 * (255 - a) * (255 - b) / 255;
      }
      // Coverage comes from the tinted glow, before restoring 6% of the source.
      glow[3] = std::max({glow[0], glow[1], glow[2]});
      for (int k = 0; k < 4; k++) glow[k] += .06f * base[k] * (1 - glow[k] / 255);
      return glow;
    });
  }
};
}  // namespace qcut::transitions
