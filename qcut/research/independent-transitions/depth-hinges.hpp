#pragma once

#include "camera-tween.hpp"
#include "orbit-camera.hpp"

namespace qcut::transitions::depth {

// Older scenes assign one quaternion directly and scale the unit mesh in
// the child transform. Rounding at the angle setter changes edge coverage.
inline Axes pitchAxes(double angle) {
  return quaternionAxes(std::sin(.5 * angle), 0, 0, std::cos(.5 * angle));
}

inline Axes yawAxes(double angle) {
  return quaternionAxes(0, std::sin(.5 * angle), 0, std::cos(.5 * angle));
}

inline auto openBoxes(double ms) {
  using camera::easedSine;
  using camera::scriptTween;
  const double front = easedSine(scriptTween(ms, 0, 1000, 1, 0));
  const double z = ms <= 1010 ? 15 + 5 * easedSine(scriptTween(ms, 0, 1000, 2, 1))
                              : 20 - 15 * easedSine(scriptTween(ms, 1000, 1000, 0, 2));
  const BoxView view{{0, 0, float(z)}};
  const auto lid = pitchAxes(-std::numbers::pi * .5 * front);
  const Axes shelf{X * 10, Y * .01f, Z * 10};
  const Axes side{X * .01f, Y * 10, Z * 10};
  auto back = view.project(Z * -5, {X * 10, Y * 10, Z * .01f});
  auto cover = view.project(Vec{0, -5, 5} + lid.y * 5, {X * 10, lid.y * 10, lid.z * .01f});
  std::array panels{back, view.project(Y * 5, shelf), view.project(Y * -5, shelf),
                    view.project(X * 5, side), view.project(X * -5, side), cover};
  for (std::size_t i = 1; i < panels.size(); ++i) panels[i].amount = 0;
  return panels;
}

inline BoxView cardView(OrbitCamera& camera, double p) {
  const double ms = std::round(p * 1e6) * .002;
  const double depart = camera::easedSine(camera::scriptTween(ms, 0, 1000, 3, 2));
  const double approach = 1 - camera::easedSine(camera::scriptTween(ms, 1000, 1000, 0, 3));
  const auto aim = [&](double t) {
    return camera.aim({float(3 * t), float(-2 * t), float(10 - 2 * t)}, RotationPath::KeyedEuler);
  };
  // Both tracks update orientation before rendering. The active track runs last.
  aim(ms <= 1010 ? approach : depart);
  return aim(ms <= 1010 ? depart : approach);
}

inline auto cardBoxes(const BoxView& view, double ms) {
  std::array<BoxInstance, 2> cards;
  for (int i = 0; i < 2; ++i) {
    const double t = camera::scriptTween(ms, 0, 2000, i + 1, i);
    const double half = .5 * std::numbers::pi * (camera::easedCircle(t) - i);
    const auto axes = keyedAxes(0, std::sin(half), 0, std::cos(half));
    cards[i] = view.project(Vec{5, 0, -.01f * i} - axes.x * 5, axes);
    cards[i].amount = i;
  }
  if (cards[0].clip[3][3] < cards[1].clip[3][3]) std::swap(cards[0], cards[1]);
  return cards;
}

inline auto tumblePlanes(double ms) {
  const double first = camera::phaseAt(ms, 0, 600);
  const double ease = 1 - camera::phaseAt(ms, 600, 700);
  const double t = 1 - ease * ease;
  const auto x = pitchAxes((30 * first * first + 60 * t) * std::numbers::pi / 180);
  const auto y = yawAxes((55 * first * first + 35 * t) * std::numbers::pi / 180);
  const auto world = [](const Axes& axes, Vec p) {
    return axes.x * p.x + axes.y * p.y + axes.z * p.z;
  };
  const Axes parent{world(y, x.x), world(y, x.y), world(y, x.z)};
  const BoxView view{{0, 0, 15}};
  const std::array offsets{Z, Y * -1, Z * -1, Y};
  std::array<BoxInstance, 5> planes;
  planes[0] = view.project({0, 0, -30}, {X * 45, Y * 45, {}});
  for (int i = 0; i < 4; ++i) {
    const auto local = pitchAxes(i * std::numbers::pi * .5);
    const auto center = world(parent, offsets[i] * 5) + Z * float(10 * t);
    planes[i + 1] = view.project(center, {parent.x * 10, world(parent, local.y) * 10, {}});
    planes[i + 1].amount = 0;
  }
  sortBackToFront(planes);
  return planes;
}

}  // namespace qcut::transitions::depth
