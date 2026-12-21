#pragma once

#include "sequence-curve.hpp"

namespace qcut::transitions {

struct LuaKey {
  double frame, value;
  ae::Easing ease{1. / 6, 1. / 6, 5. / 6, 5. / 6};

  static float sample(double frame, std::initializer_list<LuaKey> keys) {
    if (keys.size() == 0) throw std::invalid_argument("Empty Lua keyframe track");
    const auto* prior = keys.begin();
    if (frame < prior->frame) return prior->value;
    for (const auto& key : keys) {
      if (key.frame > frame) {
        const double t = (frame - prior->frame) / (key.frame - prior->frame);
        return std::lerp(prior->value, key.value, scriptedSequenceCurve(t, prior->ease, 8));
      }
      prior = &key;
    }
    return prior->value;
  }
};

}  // namespace qcut::transitions
