#pragma once

#include "box-projection.hpp"

namespace qcut::transitions::depth {

// Tracks on the same start time have distinct microsecond offsets. During
// the opening hold the five tracks are sampled 40 microseconds apart.
inline double pagePhase(double ms, int track, double duration) {
  const double elapsed = ms <= 310 ? 2 + .04 * track : ms - 300;
  const double t = std::clamp((elapsed - .001 * (track + 1)) / duration, 0., 1.);
  const double x = std::min(t, 1 - t);
  const double q = 16 * x * x * x * x * x;
  return t < .5 ? q : 1 - q;
}

inline std::array<BoxInstance, 2> unfoldBoxes(double ms) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
  const BoxView view{{0, 0, float(10 - 5 * pagePhase(ms, 4, 1400))}};
  std::array<BoxInstance, 2> boxes;
  for (int i : {0, 1}) {
    const double side = i == 0 ? -1 : 1;
    const double turn = pagePhase(ms, i, 1400);
    const double angle = turn * std::numbers::pi * .5;
    const double sine = std::sin(angle), cosine = std::cos(angle);
    const Vec center{float(side * 2.5 * (cosine + sine)), 0, float(2.5 * (cosine - sine) - 5)};

    // The pivot rotates in double precision. The mesh takes an Euler angle in degrees.
    const float half = float(side * 90 * turn) * (pi * (1.f / 360.f));
    const float s = std::sin(half), c = std::cos(half);
    const float norm = std::sqrt(s * s + c * c);
    const float y = s / norm, w = c / norm;
    const float dx = 5 * (1 - 2 * y * y), dz = 5 * (2 * y * w);
    boxes[i] = view.project(center, {{dx, 0, -dz}, {0, 10, 0}, {dz, 0, dx}});
    boxes[i].uv = {.5f * i, 0, .5f, 1};
    boxes[i].amount = 1 - pagePhase(ms, i + 2, 1000);
  }
  return boxes;
}

}  // namespace qcut::transitions::depth
