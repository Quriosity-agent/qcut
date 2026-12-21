#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

// Each axis bows along a circular arc whose radius depends on the other axis.
struct Inflate {
  struct Axis {
    float distance, slope, cross;
  };

  static Axis axis(float a, float b, float strength) {
    const float u = a * strength;
    const float d = 1 - .1f * u;
    const float r = std::sqrt(d * d + u * u * (1 - b * b));
    const float lift = u * (1 - b * b) / (d + r);
    return {a + lift, 1 + (1 - b * b) * strength / ((d + r) * r), -b * u / r};
  }

  static UV inverse(float u, float v, float strength) {
    const float x = std::abs(u), y = std::abs(v);
    float a = x, b = y;
    for (int i = 0; i < 4; ++i) {
      const auto p = axis(a, b, strength), q = axis(b, a, strength);
      const float factor = 1 / std::max(.01f, p.slope * q.slope - p.cross * q.cross);
      const float dx = p.distance - x, dy = q.distance - y;
      a = std::clamp(a - (q.slope * dx - p.cross * dy) * factor, 0.f, 1.f);
      b = std::clamp(b - (p.slope * dy - q.cross * dx) * factor, 0.f, 1.f);
    }
    return {.5f + std::copysign(.5f * a, u), .5f + std::copysign(.5f * b, v)};
  }

  static void draw(const Sampler& image, Pixels src, Output out, float strength) {
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const auto uv = inverse(2 * x / image.width - 1, 2 * y / image.height - 1, strength);
      return texture(image, src, uv);
    });
  }
};

}  // namespace qcut::transitions::ae
