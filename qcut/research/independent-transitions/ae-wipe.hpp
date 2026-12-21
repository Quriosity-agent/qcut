#pragma once

#include "ae-animated-value.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

struct Wipe {
  AnimatedValue progress;
  std::optional<AnimatedValue> wideProgress;
  float rotation = 0, feather = 0;
  bool circle = false;

  void read(MediaArchive& archive, bool radial) {
    bool wide;
    circle = radial;
    archive.record(rotation, feather, wide);
    checkMedia(std::abs(rotation) <= 360 && feather >= 0 && feather <= 1);
    progress.read(archive, 0, 1);
    if (wide) wideProgress.emplace().read(archive, 0, 1);
  }

  void apply(const Sampler& image, Pixels back, Pixels front, Output out, double time) const {
    const float w = image.width, h = image.height;
    const float t = (wideProgress && w > h ? *wideProgress : progress).at(time);
    const float dx = std::sin(rotation * radians), dy = std::cos(rotation * radians);
    const float edge = 2 * t - .5f;
    const float softness = (300 * feather + .001f) * std::min(w, h) / 720;
    const float radius = (.5f * std::hypot(w, h) + softness) * (1 - t);
    parallelPass(image, out, [&](float x, float y, std::size_t i) {
      float alpha;
      if (circle) {
        const float r = std::hypot(x - w * .5f, y - h * .5f);
        const float spread = std::min(softness, r);
        alpha = r == 0 ? float(radius > 0) : 1 - smoothStep(radius - spread, radius + spread, r);
      } else {
        const float distance = (x / w - .5f) * dx + (.5f - y / h) * dy + .5f;
        alpha = feather == 0 ? float(distance >= edge) : smoothStep(edge - feather, edge + feather, distance);
      }
      Color top = readColor(front, i);
      for (float& c : top) c = std::nearbyint(c * alpha);
      return normal(readColor(back, i), top);
    });
  }
};

}  // namespace qcut::transitions::ae
