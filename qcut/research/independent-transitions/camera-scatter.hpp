#pragma once

#include "camera-clock.hpp"
#include "camera-collage.hpp"
#include "camera-tile-rise.hpp"
#include "orbit-camera.hpp"
#include <numbers>

namespace qcut::transitions::camera {

inline double spinEase(double u) {
  const double q = std::min(u, 1 - u);
  const double value = 16 * q * q * q * q * q;
  return u < .5 ? value : 1 - value;
}

struct SpinCamera {
  Vec eye;
  double t;
};

inline SpinCamera spinCamera(double ms, const TweenClock& clock = {}) {
  const double t = spinEase(clock.phase(ms, 0, 2500, 1, 0));
  const double theta = t * std::numbers::pi * .5;
  return {{float(15 * std::sin(theta)), 0, float(15 * std::cos(theta))}, t};
}

inline depth::Axes spinAxes(double pitch, double yaw, double roll) {
  const double sx = std::sin(pitch * .5), cx = std::cos(pitch * .5);
  const double sy = std::sin(yaw * .5), cy = std::cos(yaw * .5);
  const double sz = std::sin(roll * .5), cz = std::cos(roll * .5);
  return depth::quaternionAxes(sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz,
                               cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz);
}

template <typename Place>
inline void spinPanels(double ms, ScatterStream stream, Place place, const TweenClock& clock = {}) {
  const double s = ms <= 1260 ? spinEase(clock.phase(ms, 0, 1250, 2, 1))
                              : 1 - spinEase(clock.phase(ms, 1250, 1250, 0, 2));
  constexpr double pi = std::numbers::pi;
  const Vec normals[] = {Z, X, Z * -1, X * -1, Y, Y * -1};
  const depth::Axes groups[] = {{}, spinAxes(0, -pi * .5, 0), spinAxes(0, pi, 0),
                                spinAxes(0, pi * .5, 0), spinAxes(pi * .5, 0, 0),
                                spinAxes(-pi * .5, 0, 0)};
  for (int face = 0; face < 6; ++face) {
    const bool mirror = face == 1 || face == 2 || face == 5;
    const auto& group = groups[face];
    const auto turn = [&](Vec v) { return group.x * v.x + group.y * v.y + group.z * v.z; };
    const Vec center = normals[face] * float(5 + 3 * s);
    for (int tile = 0; tile < 4; ++tile) {
      const int col = tile % 2, row = tile / 2;
      const float d = 2.5 + (1 + 2 * stream.next()) * s * std::numbers::sqrt2 * .5;
      const Vec point = center + turn({(2 * col - 1) * d, (1 - 2 * row) * d, 0});
      const auto angle = [&]() { return (stream.next() - .5) * pi * s / 3; };
      const double pitch = angle(), yaw = angle(), roll = angle();
      const auto axes = spinAxes(pitch, yaw, roll);
      place(point, turn(axes.x), turn(axes.y), col, row, mirror);
    }
  }
}

inline depth::BoxView screenSpinView(depth::OrbitCamera& camera, double p,
                                     const TweenClock& clock = {}) {
  const auto [eye, t] = spinCamera(std::round(p * 1e6) * .0025, clock);
  // The look-at target is reflected through the float eye before the direction is formed.
  const Vec reflected{float(2. * eye.x - 5 * t), 0, float(2. * eye.z - 5 * (1 - t))};
  const auto view = camera.aim(reflected - eye, depth::RotationPath::ScriptYaw);
  return {eye, view.axes};
}

class ScreenSpinTrack {
  depth::OrbitHistory history_;

 public:
  explicit ScreenSpinTrack(std::size_t intervals) : history_(intervals) {}
  depth::BoxView at(double p, const TweenClock& clock = {}) {
    return history_.at(p, [&](depth::OrbitCamera& camera, double t) {
      return screenSpinView(camera, t, clock);
    });
  }
};

inline Scene screenSpin(Pixels a, Pixels b, double ms,
                         const ScatterStream& layout = ScatterStream::defaultSeed,
                         std::optional<depth::BoxView> view = std::nullopt,
                         const TweenClock& clock = {}) {
  if (!view) {
    depth::OrbitCamera camera;
    view = screenSpinView(camera, ms / 2500, clock);
  }
  const auto [eye, t] = spinCamera(ms, clock);
  const Vec target{float(5 * t), 0, float(5 * (1 - t))};
  Scene scene(eye - target, Composite::Replace, 255);
  scene.useSnappedFilteredMix();
  scene.useRasterDepth();
  spinPanels(ms, layout, [&](Vec point, Vec dx, Vec dy, int col, int row, bool mirror) {
    const auto plane = view->project(point, {dx * 5, dy * 5, {}});
    scene.add(mirror ? b : a, point - target, dx * 2.5f, dy * 2.5f, mirror ? -.5f : .5f,
              mirror ? 1 - col * .5f : col * .5f, 1, true, .5f, row * .5f, {&plane.clip});
  }, clock);
  return scene;
}

#ifdef QCUT_METAL_BOX
inline auto screenSpinPlanes(const depth::BoxView& view, double ms, const ScatterStream& layout,
                             const TweenClock& clock = {}) {
  std::array<depth::BoxInstance, 24> planes;
  int index = 0;
  spinPanels(ms, layout, [&](Vec point, Vec dx, Vec dy, int col, int row, bool mirror) {
    auto& plane = planes[index++];
    plane = view.project(point, {dx * 5, dy * 5, {}});
    plane.uv = {mirror ? 1 - col * .5f : col * .5f, (1 - row) * .5f, mirror ? -.5f : .5f, .5f};
    plane.amount = mirror ? 1 : 0;
  }, clock);
  return planes;
}
#endif

inline Color scatterColor(Color c) {
  const float alpha = c[3] / 255;
  const float mask = alpha * (2 - alpha);
  return mixColor(Color{0, 0, 0, 255}, c, mask);
}

}  // namespace qcut::transitions::camera
