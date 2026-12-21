#pragma once

#include "camera-scenes.hpp"

namespace qcut::transitions::camera {
inline float cube(float t) { return t * t * t; }

inline float collapseGain(float ms) {
  return 1 + .8f * (cube(1 - phaseAt(ms, 835, 415)) - cube(1 - phaseAt(ms, 800, 35)));
}

inline Scene collapse(Pixels a, float ms) {
  const float lift = 8 * (sine(phaseAt(ms, 200, 200)) - sine(phaseAt(ms, 1400, 400)));
  const float move = 1 - cube(1 - phaseAt(ms, 200, 600)) - cube(phaseAt(ms, 800, 600));
  const float squash = 1 - phaseAt(ms, 800, 35);
  const float delta = .1f * (1 - squash * squash) - .2f * quad(phaseAt(ms, 835, 105)) +
                      .13f * quad(phaseAt(ms, 940, 140)) - .03f * quad(phaseAt(ms, 1080, 170));
  const Vec dx = X * (2 + 2 * delta), dy = Y * (2 - 2 * delta), dz = Z * (2 + 2 * delta);
  const float phase = sine(phaseAt(ms, 200, 1200));
  Scene scene({0, lift, 18 + lift}, Composite::Replace, 0, false, 162);
  // When the projected faces coincide the outer columns win the depth tie.
  // Keep the middle cell fixed, since its inward direction is undefined.
  for (const int x : {0, 2, 1})
    for (int y = 0; y < 3; ++y)
      for (int z = 0; z < 3; ++z) {
        const Vec p{4.f * x - 4, 4 - 4.f * y, 4.f * z - 4};
        const Vec center = p.dot(p) > 0 ? p - p.unit() * (6 * move) : p;
        auto side = [&](Vec offset, Vec u, Vec v, int i, int j) {
          scene.add(a, center + offset, u, v, 1.f / 3, i / 3.f, phase, true, 1.f / 3, j / 3.f);
        };
        side(dx, dz * -1, dy, 2 - z, y);
        side(dx * -1, dz, dy, z, y);
        side(dy, dx, dz * -1, x, 2 - z);
        side(dy * -1, dx, dz, x, z);
        side(dz, dx, dy, x, y);
        side(dz * -1, dx * -1, dy, 2 - x, y);
      }
  return scene;
}
}  // namespace qcut::transitions::camera
