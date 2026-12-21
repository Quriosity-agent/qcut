#pragma once

#include "ae-keyframes.hpp"

namespace qcut::transitions {

// The sequence clock has a finer inverse-time grid than the composition clock.
inline double scriptedSequenceCurve(double p, ae::Easing ease, int bits = 14) {
  if (p < 0 || p >= 1) return std::clamp(p, 0., 1.);
  double lo = 0, hi = 1;
  for (int i = 0; i < bits; ++i) {
    const double t = (lo + hi) / 2;
    if (ae::cubic(0, ease.x1, ease.x2, 1, t) > p) hi = t;
    else lo = t;
  }
  return ae::cubic(0, ease.y1, ease.y2, 1, (lo + hi) / 2);
}

// The older clock holds the exact first sample. Scripted layers invert time
// even at zero, which can put a shutter sample just beyond the boundary.
inline double sequenceCurve(double p, ae::Easing ease, int bits = 14) {
  return p == 0 ? 0 : scriptedSequenceCurve(p, ease, bits);
}

}  // namespace qcut::transitions
