#pragma once

#include "camera-scenes.hpp"

namespace qcut::transitions::camera {

inline Scene polyCube(Pixels a, Pixels b, double ms) {
  const auto tween = [&](double delay, double span) { return quad(phaseAt(ms, delay, span)); };
  const float turn = tween(200, 1500);
  const float angle = 2 * pi * turn, tilt = std::sin(pi * turn) * pi / 6;
  const auto rotate = [&](Vec p) { return p.roll(tilt).yaw(angle).pitch(tilt); };
  const float z = 15 + 20 * (tween(200, 750) - tween(950, 750));
  Scene scene({0, 0, z}, Composite::Replace, 0);
  scene.useSnappedFilteredMix();
  const Vec x = rotate(X), y = rotate(Y), f = rotate(Z);
  const auto face = [&](Pixels src, Vec normal, Vec right, Vec up, double delay, float blend) {
    const float distance = 5 + (delay ? 17 * tween(delay, 850) : 0);
    scene.box(src, normal * distance, right * 5, up * 5, normal * .0005f, 1, 0, blend);
  };
  face(a, f, x, y, 0, tween(800, 850));
  face(b, f * -1, x * -1, y, 550, 1);
  face(a, x, f * -1, y, 350, 0);
  face(b, x * -1, f, y, 650, 1);
  face(a, y, x, f * -1, 450, 0);
  face(b, y * -1, x, f, 750, 1);
  return scene;
}

}  // namespace qcut::transitions::camera
