#pragma once

#include "camera-clock.hpp"
#include <algorithm>
#include <cmath>
#include <numbers>

namespace qcut::transitions::camera {

// At seek, one family holds the initial pose for 10 ms. The other samples
// pending tweens in descending delay order, with stable ties in creation order.
inline double phaseAt(double ms, double delay, double duration) {
  return ms <= delay + 10 ? 0 : std::min(1., (ms - delay) / duration);
}
inline double ranked(double ms, double delay, double duration, int rank) {
  return ms <= delay + 10 ? (2 + .04 * rank) / duration : phaseAt(ms, delay, duration);
}

// During setup the script clock advances at least one microsecond per start.
// Seek updates keep that offset until a tween has completed and is restarted.
inline double scriptTween(double ms, double delay, double duration, int rank, int index) {
  static const TweenClock clock;
  return clock.phase(ms, delay, duration, rank, index);
}

inline double easedSine(double t) {
  return .5 - .5 * std::cos(std::numbers::pi * t);
}

inline double easedQuad(double t) {
  const double edge = std::min(t, 1 - t);
  return t < .5 ? 2 * edge * edge : 1 - 2 * edge * edge;
}

inline double easedCircle(double t) {
  const double d = 2 * std::min(t, 1 - t);
  return .5 + .5 * std::copysign(std::sqrt(1 - d * d), t - .5);
}

}  // namespace qcut::transitions::camera
