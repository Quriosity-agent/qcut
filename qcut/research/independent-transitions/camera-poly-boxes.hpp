#pragma once

#include "camera-scenes.hpp"
#include "camera-plate-axes.hpp"

namespace qcut::transitions::camera {

inline std::array<depth::BoxInstance, 6> polyBoxes(double ms) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
  const auto tween = [&](double delay, double span) {
    const double t = phaseAt(ms, delay, span);
    return t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
  };
  constexpr double half = std::numbers::pi * .5;
  const double turn = tween(200, 1500);
  const double tilt = std::sin(std::numbers::pi * turn) * std::numbers::pi / 6;
  const auto group = keyedPlateAxes(tilt, 2 * std::numbers::pi * turn, tilt);
  const float z = 15 + 20 * (tween(200, 750) - tween(950, 750));
  const depth::BoxView view{{0, 0, z}};
  const auto world = [&](Vec p) { return group.x * p.x + group.y * p.y + group.z * p.z; };
  const auto plate = [&](Vec normal, double pitch, double yaw, double delay, float blend) {
    const float distance = 5 + (delay ? 17 * tween(delay, 850) : 0);
    const auto local = keyedPlateAxes(pitch, yaw, 0);
    auto box = view.project(world(normal * distance), {world(local.x), world(local.y), world(local.z)});
    box.amount = blend;
    return box;
  };
  return {plate(Z, 0, 0, 0, tween(800, 850)), plate(Z * -1, 0, 2 * half, 550, 1),
          plate(X, 0, half, 350, 0), plate(X * -1, 0, -half, 650, 1),
          plate(Y, -half, 0, 450, 0), plate(Y * -1, half, 0, 750, 1)};
}

}  // namespace qcut::transitions::camera
