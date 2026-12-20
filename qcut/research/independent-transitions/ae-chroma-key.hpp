#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions::ae {

struct ChromaKey {
  struct Sample {
    float y, u, v, hue, chroma;

    explicit Sample(Color p) {
      const float r = p[0] / 255, g = p[1] / 255, b = p[2] / 255;
      y = .299f * r + .587f * g + .114f * b;
      u = std::clamp(.492f * (b - y), -.5f, .5f);
      v = std::clamp(.877f * (r - y), -.5f, .5f);
      const float peak = std::max({r, g, b});
      chroma = peak - std::min({r, g, b});
      if (chroma == 0) hue = 0;
      else if (peak == r) hue = (g - b) / chroma;
      else if (peak == g) hue = 2 + (b - r) / chroma;
      else hue = 4 + (r - g) / chroma;
      hue /= 6;
      if (hue < 0) hue += 1;
    }
  };

  Sample key;
  float threshold;
  bool keyOnPlane;

  static float unit(float x) { return std::clamp(x, 0.f, 1.f); }
  static float square(float x) { return x * x; }
  static float length(float x, float y) { return std::sqrt(x * x + y * y); }

  float chromaDistance(const Sample& sample, float r) const {
    // The two foci lie on the same chroma ray, extending tolerance toward vivid colors.
    const float lens = unit(10 * (threshold - .05f));
    const float extend = threshold * lens * std::clamp(2 / std::max(.1f, r), 1.f, 10.f);
    const float du = sample.u - key.u, dv = sample.v - key.v;
    const float distance = length(du, dv) + length(du - key.u * extend, dv - key.v * extend) - r * extend;
    const float bias = std::clamp(r, .05f, .6f);
    const float weight = unit(sample.y / std::max(.2f, key.y)) * (1 - unit(4 * r * r)) *
                         (1 - unit((threshold - .4f) * 5));
    const float limit = bias * std::lerp(1.f, bias, weight) * 1.8f * std::sqrt(threshold);
    const float gain = std::lerp(.05f, std::max(.1f, .19f - .1f * sample.y * key.y), lens);
    return std::pow(std::max(0.f, distance - limit) / gain, 2 - 1.4f * r);
  }

  float hueDistance(const Sample& sample, float vivid) const {
    const float delta = std::abs(sample.hue - key.hue);
    const float width = .12f + .1f * unit((threshold - .4f) * 2);
    const float hue = unit((std::min(delta, 1 - delta) - width) * 12);
    const float strength = unit((sample.chroma - (key.chroma - .1f) * square(1 - threshold)) *
                                (10 + 50 * unit(threshold - .4f)));
    return vivid * (1 - unit((threshold - .85f) * 8)) * (1 - (1 - hue) * strength);
  }

  float coverage(Color p) const {
    if (threshold < .001f) return 1;
    const Sample sample(p);
    const float r = length(key.u, key.v);
    const float vivid = unit(15 * (key.chroma - .02f));
    const float luminance = std::lerp(1.f, std::max(unit(1.5f - r * 20), 1 - vivid),
                                      unit(3 * (threshold - .15f))) *
                            (1 - unit(25 * (key.chroma - .25f)) * unit(threshold * 10));
    const float delta = std::abs(sample.y - key.y) / std::max(1 - key.y, key.y);
    const float value = (delta - .648f * threshold) / .07f * luminance;
    const float level = std::max({value, chromaDistance(sample, r), hueDistance(sample, vivid)});
    const float contrast = 1 + unit((threshold - .5f) * 4);
    return unit((std::min(level, (level - .5f) * contrast + .4f) - .2f) * 1.25f);
  }
};

}  // namespace qcut::transitions::ae
