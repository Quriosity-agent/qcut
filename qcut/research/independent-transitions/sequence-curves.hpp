#pragma once

#include "ae-keyframes.hpp"

namespace qcut::transitions {

// Scripted layers use a 1e-4 inverse-time tolerance.
inline double sequenceEase(double x, ae::Easing curve) {
  if (x < 0 || x >= 1) return std::clamp(x, 0., 1.);
  double lo = 0, hi = 1;
  for (int i = 0; i < 14; ++i) {
    double t = (lo + hi) / 2;
    if (ae::cubic(0, curve.x1, curve.x2, 1, t) > x)
      hi = t;
    else
      lo = t;
  }
  return ae::cubic(0, curve.y1, curve.y2, 1, (lo + hi) / 2);
}

}  // namespace qcut::transitions
