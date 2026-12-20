#pragma once

#include "camera-scenes.hpp"

namespace qcut::transitions::camera {
// At seek, the target tween aims the camera before the active Z tween moves
// it. The pending or most recently completed tween supplies this distance.
inline float blockFocus(float ms) {
  if (ms <= 1110 || ms >= 1270) return 20;
  if (ms < 1205) return 19;
  if (ms < 1240) return 20.33f;
  return 19.96f;
}

inline Scene blocks(Pixels a, Pixels b, float ms) {
  auto linear = [&](float t, float duration) { return float(phaseAt(ms, t, duration)); };
  auto ease = [&](float t, float duration) { return quad(linear(t, duration)); };
  auto fall = [&](float t, float duration) {
    const float v = 1 - linear(t, duration);
    return v * v;
  };
  const float target = 12 * (ease(200, 800) - ease(1000, 800));
  const float z = 19 + fall(1100, 35) + 1.33f * ease(1135, 70) - .37f * ease(1205, 35) +
                  .04f * ease(1240, 30);
  const float aim = target * z / blockFocus(ms);
  Scene scene({0, -aim, z}, Composite::Straight, 0, false, 97);
  scene.add(a, {0, -aim, -2.6f * (1 - fall(0, 200))}, X * 10, Y * 10);
  scene.setBlend(Composite::Replace);
  auto batch = [&](int gx, int gy, Vec move, float pitch, float roll, float scale, float gain) {
    auto turn = [&](Vec axis) { return axis.pitch(pitch).roll(roll) * (2.5f * scale); };
    const Vec dx = turn(X), dy = turn(Y), dz = turn(Z);
    const Vec center = Vec{gx * 10.f - 5, 5 - gy * 10.f - aim, 0} + move;
    for (int i = 0; i < 4; ++i) {
      const int x = i % 2, y = i / 2;
      const Vec p = center + dx * (2 * x - 1) + dy * (1 - 2 * y);
      auto face = [&](Vec d, Vec u, Vec v) {
        scene.add(b, p + d, u, v, .25f, (2 * gx + x) * .25f, gain, true, .25f,
                  (2 * gy + y) * .25f);
      };
      face(dx, dz * -1, dy);
      face(dx * -1, dz, dy);
      face(dy, dx, dz * -1);
      face(dy * -1, dx, dz);
      face(dz, dx, dy);
      face(dz * -1, dx * -1, dy);
    }
  };
  const float land = 1 - ease(1500, 500);
  batch(0, 0, {-50 * fall(900, 600), 4 * land, 15 * land}, 0, 0, 1, 1);
  // The orientation round trip locks pitch at the Euler singularity.
  const float pitch = -pi * .5f * (1 - ease(700, 200));
  const float locked = std::sin(pitch) <= -.999f ? -pi * .5f : pitch;
  batch(1, 0, {55 * fall(100, 600), 17 * (1 - ease(1100, 200)), 0},
        locked, 0, 1, 1);
  const float light = 1 + .8f * (fall(1135, 415) - fall(1100, 35));
  const float scale = 1 + .1f * linear(1100, 35) - .13f * linear(1135, 105) +
                      .03f * linear(1240, 310);
  batch(0, 1, {0, 10 * (1 - ease(1400, 600)), 54 * fall(400, 800) + 1 - linear(1200, 200)},
        0, -pi * .5f * (1 - ease(1100, 100)), scale, light);
  batch(1, 1, {0, 47 * fall(0, 600), 13 * (1 - ease(600, 400))}, 0, 0, 1, 1);
  return scene;
}
}  // namespace qcut::transitions::camera
