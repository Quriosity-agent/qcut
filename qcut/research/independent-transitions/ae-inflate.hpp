#pragma once

#include "ae-fisheye.hpp"

namespace qcut::transitions::ae {

#ifdef QCUT_METAL_AE_TWIST
bool metalInflate(const Sampler& image, Pixels src, Output out, float strength,
                  const WarpUV& texture);
#endif

struct Inflate {
  static float axis(float x, float y, float strength) {
    const float t = std::abs(x) * strength;
    const float d = 1 - .1f * t;
    const float rise = 1 - y * y;
    // Rationalize the circular arc near the center, where its radius diverges.
    const float lift = t * rise / (d + std::sqrt(d * d + t * t * rise));
    return x + std::copysign(lift, x);
  }

  static void draw(const Sampler& image, Pixels src, Output out, float strength,
                   const WarpUV& texture = {}) {
    if (strength <= .0001f) strength = 0;
#ifdef QCUT_METAL_AE_TWIST
    if (metalInflate(image, src, out, strength, texture)) return;
#endif
    const auto project = [&](const FisheyePlane::Vertex& p) {
      return UV{.5f + .5f * axis(p.x, p.y, strength),
                .5f + .5f * axis(p.y, p.x, strength)};
    };
    warpPlane(image, out, project, [&](float u, float v) {
      return samplePlate(image, src, {u, v});
    }, texture);
  }
};

}  // namespace qcut::transitions::ae
