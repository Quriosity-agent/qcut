#pragma once

#include "camera-scenes.hpp"
#ifdef QCUT_METAL_BOX
#include "camera-plate-axes.hpp"
#endif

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
  scene.useSnappedFilteredMix();
  scene.useRasterDepth();
  scene.add(a, {0, -aim, -2.6f * (1 - fall(0, 200))}, X * 10, Y * 10);
  scene.setBlend(Composite::Replace);
  auto batch = [&](int gx, int gy, Vec move, float pitch, float roll, float scale, float gain) {
    auto turn = [&](Vec axis) { return axis.pitch(pitch).roll(roll) * (2.5f * scale); };
    const Vec dx = turn(X), dy = turn(Y), dz = turn(Z);
    const Vec center = Vec{gx * 10.f - 5, 5 - gy * 10.f - aim, 0} + move;
    for (int i = 0; i < 4; ++i) {
      const int x = i % 2, y = i / 2;
      const Vec p = center + dx * (2 * x - 1) + dy * (1 - 2 * y);
      scene.box(b, p, dx, dy, dz, .25f, (2 * gx + x) * .25f, gain, .25f,
                (2 * gy + y) * .25f);
    }
  };
  const float land = 1 - ease(1500, 500);
  batch(0, 0, {-50 * fall(900, 600), 4 * land, 15 * land}, 0, 0, 1, 1);
  const float pitch = -pi * .5f * (1 - ease(700, 200));
  const float locked = locksPitch(pitch) ? -pi * .5f : pitch;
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

#ifdef QCUT_METAL_BOX
// Pending distance tweens run before the first look-at. With none pending,
// that look-at still sees the previous frame's distance. The completed
// tweens then move the eye again before the second look-at.
inline float blockStartDistance(double ms, float previous) {
  if (ms <= 1110) return 20;
  if (ms <= 1145) return 19;
  if (ms <= 1215) return 20.33f;
  if (ms <= 1250) return 19.96f;
  return previous > 0 ? previous : 20;
}

inline depth::BoxView blockView(depth::OrbitCamera& camera, double p) {
  const double ms = std::round(p * 1e6) * .002;
  const auto ease = [&](double delay, double span) { return easedQuad(phaseAt(ms, delay, span)); };
  const double fall = 1 - phaseAt(ms, 1100, 35);
  const double progress = ease(200, 800) - ease(1000, 800);
  const float z = 19 + fall * fall + 1.33 * ease(1135, 70) - .37 * ease(1205, 35) +
                  .04 * ease(1240, 30);
  const float initial = blockStartDistance(ms, camera.eye().z);
  camera.aim({0, -12, initial}, depth::RotationPath::KeyedEuler);
  camera.aim({0, float(-12 * progress), blockFocus(ms)}, depth::RotationPath::KeyedEuler);
  return camera.move({0, 0, z});
}

inline auto blockBoxes(const depth::BoxView& view, double ms) {
  const auto phase = [&](double delay, double span) { return phaseAt(ms, delay, span); };
  const auto ease = [&](double delay, double span) { return easedQuad(phase(delay, span)); };
  const auto fall = [&](double delay, double span) {
    const double edge = 1 - phase(delay, span);
    return edge * edge;
  };
  std::array<depth::BoxInstance, 17> boxes;
  boxes[0] = view.project({0, 0, float(-2.6 * (1 - fall(0, 200)))}, {});
  boxes[0].amount = 0;
  const auto batch = [&](int col, int row, double dx, double dy, double dz,
                         depth::Axes axes, float scale, float gain) {
    const Vec center{float(10 * col - 5 + dx), float(5 - 10 * row + dy), float(dz)};
    const depth::Axes group{axes.x * scale, axes.y * scale, axes.z * scale};
    for (int i = 0; i < 4; ++i) {
      const int x = i % 2, y = i / 2;
      const Vec pos = group.x * (5.f * x - 2.5f) + group.y * (2.5f - 5.f * y) + center;
      auto& box = boxes[1 + 4 * (2 * row + col) + i];
      box = view.project(pos, group);
      box.uv = {(2 * col + x) * .25f, (3 - 2 * row - y) * .25f, .25f, .25f};
      box.dispersion = gain;
    }
  };
  constexpr double turn = -.5 * std::numbers::pi;
  const double land = 1 - ease(1500, 500);
  batch(0, 0, -50 * fall(900, 600), 4 * land, 15 * land, {}, 1, 1);
  batch(1, 0, 55 * fall(100, 600), 17 * (1 - ease(1100, 200)), 0,
        keyedPlateAxes(turn * (1 - ease(700, 200)), 0, 0), 1, 1);
  const float light = 1 + .8 * (fall(1135, 415) - fall(1100, 35));
  const float scale = 1 + .1 * phase(1100, 35) - .13 * phase(1135, 105) + .03 * phase(1240, 310);
  batch(0, 1, 0, 10 * (1 - ease(1400, 600)), 54 * fall(400, 800) + 1 - phase(1200, 200),
        keyedPlateAxes(0, 0, turn * (1 - ease(1100, 100))), scale, light);
  batch(1, 1, 0, 47 * fall(0, 600), 13 * (1 - ease(600, 400)), {}, 1, 1);
  depth::sortBackToFront(boxes);
  return boxes;
}
#endif
}  // namespace qcut::transitions::camera
