#pragma once

#include "camera-blocks.hpp"
#include "camera-plate-axes.hpp"

namespace qcut::transitions::camera {

inline depth::BoxInstance pivotBox(double ms) {
  const auto phase = [&](double delay, double span) { return easedQuad(phaseAt(ms, delay, span)); };
  const double pull = ms <= 410 ? phase(50, 350) : 1 - phase(400, 350);
  const depth::BoxView view{{0, 0, float(15 + 4 * pull)}};
  // Three successive quarter-turns about world axes. At the second and
  // third keys, composing before conversion preserves the YXZ pitch lock.
  constexpr auto quarter = std::numbers::pi / 4;
  const double x = quarter * phase(50, 266.7), y = quarter * phase(316.7, 266.7);
  const double z = quarter * phase(583.4, 166.6);
  depth::Axes axes;
  if (z > 0) {
    const double u = .5 * (std::cos(z) - std::sin(z)), v = .5 * (std::cos(z) + std::sin(z));
    axes = depth::keyedAxes(u, v, -u, v);
  } else if (y > 0) {
    const double u = std::sqrt(.5) * std::cos(y), v = std::sqrt(.5) * std::sin(y);
    axes = depth::keyedAxes(u, v, -v, u);
  } else {
    axes = depth::keyedAxes(std::sin(x), 0, 0, std::cos(x));
  }
  auto cube = view.project({}, axes);
  cube.amount = phase(50, 700);
  return cube;
}

inline depth::BoxView rollView(depth::OrbitCamera& camera, double p) {
  const double ms = std::round(p * 1e6) * .002;
  const double depart = easedQuad(scriptTween(ms, 50, 950, 3, 1));
  const double approach = 1 - easedQuad(scriptTween(ms, 1000, 950, 0, 2));
  const auto aim = [&](double t) {
    return camera.aim({float(5 * t), float(5 * t), float(15 + 10 * t)},
                      depth::RotationPath::KeyedEuler);
  };
  aim(ms <= 1010 ? approach : depart);
  return aim(ms <= 1010 ? depart : approach);
}

inline depth::BoxInstance rollingBox(const depth::BoxView& view, double ms) {
  const float angle = 360 * easedQuad(scriptTween(ms, 50, 1900, 2, 0));
  const auto axes = depth::degreeAxes(0, angle, angle);
  auto box = view.project({}, {axes.x * 10, axes.y * 10, axes.z * 10});
  box.amount = easedQuad(scriptTween(ms, 200, 1600, 1, 3));
  box.dispersion = 10 * scriptTween(ms, 0, 2000, 4, 4);
  return box;
}

inline depth::BoxView columnView(depth::OrbitCamera& camera, double p) {
  const double ms = std::round(p * 1e6) / 1e6 * 2000;
  const double t = std::numbers::pi * easedSine(ranked(ms, 200, 1600, 101));
  const double h = std::sin(t), r = 12 + 5 * h;
  return camera.aim({float(r * h), float(2 * h), float(r * std::cos(t))},
                    depth::RotationPath::KeyedEuler);
}

inline auto columnBoxes(const depth::BoxView& view, double ms) {
  const auto arc = [&](double delay, double span, int rank) {
    return easedSine(ranked(ms, delay, span, rank));
  };
  const auto group = depth::degreeAxes(0, 180 * arc(0, 1800, 0), 0);
  const float wipe = arc(500, 1000, 50);
  std::array<depth::BoxInstance, 100> boxes;
  for (int row = 0; row < 10; ++row) {
    for (int col = 0; col < 10; ++col) {
      const int delay = 200 + 60 * col;
      const int rank = (9 - col) * 10 + row + (delay < 500);
      const double angle = 2 * std::numbers::pi * arc(delay, 1000, rank);
      const float x = col - 4.5 + 8 * std::sin(angle), z = 8 * (std::cos(angle) - 1);
      auto& box = boxes[10 * row + col];
      box = view.project(group.x * x + group.z * z + Y * (4.5f - row), group);
      box.uv = {col / 10.f, (9 - row) / 10.f, .1f, .1f};
      box.amount = wipe;
    }
  }
  depth::sortBackToFront(boxes);
  return boxes;
}

inline depth::BoxView foldedView(depth::OrbitCamera& camera, double p) {
  const double ms = std::round(p * 1e6) * .0018;
  const double lift = ms <= 1410 ? easedSine(phaseAt(ms, 200, 400))
                                 : 1 - easedSine(phaseAt(ms, 1400, 400));
  camera.aim({0, 6, 16}, depth::RotationPath::KeyedEuler);
  return camera.aim({0, float(6 * lift), float(10 + 6 * lift)}, depth::RotationPath::KeyedEuler);
}

inline auto foldedPlanes(const depth::BoxView& view, double ms) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
  const double phase = easedCircle(phaseAt(ms, 600, 400));
  const auto group = depth::degreeAxes(0, 360 * phase, 0);
  const auto world = [&](Vec p) { return group.x * p.x + group.y * p.y + group.z * p.z; };
  std::array<depth::BoxInstance, 9> planes;
  for (int i = 0; i < 9; ++i) {
    const int x = i % 3 - 1, y = 1 - i / 3;
    const double t = ms < 1000 ? easedSine(phaseAt(ms, 200 + 40 * craneClose[i], 400))
                               : 1 - easedSine(phaseAt(ms, 1000 + 40 * craneOpen[i], 400));
    const double pitch = cranePitch[i] * std::numbers::pi * .25;
    const double roll = (y < 0 ? x : -x) * std::numbers::pi * .125;
    const double a = std::sin(pitch) * std::cos(roll) * t, b = -std::sin(pitch) * std::sin(roll) * t;
    const double c = std::cos(pitch) * std::sin(roll) * t, d = std::cos(pitch) * std::cos(roll) * t + 1 - t;
    const double norm = std::sqrt(a * a + b * b + c * c + d * d);
    const auto axes = depth::keyedAxes(a / norm, b / norm, c / norm, d / norm);
    const auto to = craneDestination[i];
    const Vec pos{float(x * (10. / 3) * (1 - t) + to.x * t),
                  float(y * (10. / 3) * (1 - t) + to.y * t), float(to.z * t)};
    const Vec normal = world(axes.z);
    auto& box = planes[i];
    box = view.project(world(pos) + normal * .005f, {world(axes.x), world(axes.y), normal});
    box.uv = {(x + 1) / 3.f, (y + 1) / 3.f, 1.f / 3, 1.f / 3};
    box.amount = phase;
  }
  depth::sortBackToFront(planes);
  return planes;
}

inline depth::BoxView glintView(depth::OrbitCamera& camera, double p) {
  const double ms = std::round(p * 1e6) / 1e6 * 1500;
  const double d = ms <= 1310 ? easedQuad(phaseAt(ms, 200, 200))
                              : 1 - easedQuad(phaseAt(ms, 1300, 200));
  camera.aim({0, 18, 28}, depth::RotationPath::KeyedEuler);
  return camera.aim({0, float(18 * d), float(10 + 18 * d)}, depth::RotationPath::KeyedEuler);
}

inline auto glintBoxes(const depth::BoxView& view, double ms) {
  const auto axes = depth::degreeAxes(0, -180 * easedQuad(phaseAt(ms, 200, 1100)), 0);
  auto page = view.project(axes.x * 5 - X * 5, axes);
  page.amount = 0;
  auto backing = view.project({0, 0, -.01f}, {});
  backing.dispersion = easedQuad(phaseAt(ms, 1300, 200));
  std::array cards{page, backing};
  depth::sortBackToFront(cards);
  return cards;
}

}  // namespace qcut::transitions::camera
