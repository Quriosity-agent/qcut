#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

struct Vignette {
  Color tint{};
  float midpoint = .5f, rounding = 0, feather = 1;

  static float opacity(float amount) {
    constexpr float response[] = {14.1622f, -56.7089f, 88.4132f, -64.6869f,
                                  19.1491f, -.120212f, .791515f};
    float value = 0;
    for (float c : response) value = (value + c) * amount;
    return std::clamp(value, 0.f, 1.f);
  }

  void apply(const Sampler& size, Pixels input, Output out, float amount) const {
    const float w = size.width, h = size.height;
    const float small = std::min(w, h), ratio = small / std::max(w, h);
    const float corner = .96f - .7f * ratio;
    const float major = rounding * corner;
    const float minor = std::max(major - (1 - ratio), 0.f);
    const float roundingRatio = minor > 0 ? minor / (corner - (1 - ratio)) : 0;
    const float inset = roundingRatio * (.23f + .09f * ratio);
    const float ax = (w >= h ? major : minor) / (2 * ratio) + inset;
    const float ay = (w >= h ? minor : major) / (2 * ratio) + inset;
    const float mix = std::min(1.f, rounding / std::max(.00001f, 1 - ratio));
    const float sx = std::lerp(1.f, w / small, mix) / w;
    const float sy = std::lerp(1.f, h / small, mix) / h;
    const float scale = .86f + 5.33f * ratio - 6.09f * std::pow(ratio, .881f);
    const float radius = std::sqrt(.5f) + midpoint * (.5f + .15f * midpoint) *
                         std::lerp(1.f, scale, rounding * rounding);
    const float falloff = feather * (1 - .46508f * std::pow(midpoint, 5.21286f) - .33492f * midpoint)
                          * std::lerp(1.f, .1f / std::sqrt(ratio), roundingRatio);
    const float power = 1 / (falloff >= .5f ? .4f * falloff : .38f * falloff + .01f);
    const float pivot = .5f - .17f * falloff * falloff;
    const float weight = opacity(amount);
    parallelPass(size, out, [&](float x, float y, std::size_t i) {
      const float dx = std::abs(x - .5f * w) * sx - ax;
      const float dy = std::abs(y - .5f * h) * sy - ay;
      const float distance = std::hypot(std::max(dx, 0.f), std::max(dy, 0.f)) +
                             std::min(std::max(dx, dy), 0.f) + inset;
      const float t = std::clamp(distance / radius, 0.f, 1.f);
      const float alpha = weight * (t < pivot ? pivot * std::pow(t / pivot, power) :
                              1 - (1 - pivot) * std::pow((1 - t) / (1 - pivot), power));
      auto p = readColor(input, i);
      const float base = (1 - alpha) * p[3] / 255;
      const float sum = base + alpha;
      for (int k = 0; k < 3; ++k) p[k] = (tint[k] * alpha + p[k] * base) / std::max(1e-5f, sum);
      p[3] = 255 * sum;
      return p;
    });
  }
};

}  // namespace qcut::transitions::ae
