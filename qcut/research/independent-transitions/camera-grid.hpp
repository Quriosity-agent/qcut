#pragma once

#include "camera-scenes.hpp"
#include "orbit-camera.hpp"

namespace qcut::transitions::camera {

inline double gridEase(double t) {
  return .5 - .5 * std::cos(t * std::numbers::pi);
}

inline depth::BoxView collapseView(depth::OrbitCamera& camera, double p) {
  const double ms = std::round(p * 1e6) * .0018;
  const double h = 8 * (gridEase(phaseAt(ms, 200, 200)) - gridEase(phaseAt(ms, 1400, 400)));
  // The height and distance tracks each update the look-at transform.
  camera.aim({0, 8, 26}, depth::RotationPath::KeyedPitch);
  return camera.aim({0, float(h), float(18 + h)}, depth::RotationPath::KeyedPitch);
}

inline depth::BoxView voxelView(depth::OrbitCamera& camera, double p) {
  const double ms = std::round(p * 1e6) * .002;
  const double a = gridEase(ranked(ms, 200, 1600, 17)) * std::numbers::pi;
  return camera.aim({float(10 * std::cos(std::numbers::pi * .5 + a)),
                     float(4 * std::sin(a)), float(10 * std::cos(a))});
}

using CollapseTrack = depth::OrbitTrack<collapseView>;
using VoxelTrack = depth::OrbitTrack<voxelView>;

template<int Side, class Position>
auto projectGrid(const depth::BoxView& view, depth::Axes axes, float blend, float gain,
                 Position position) {
  std::array<depth::BoxInstance, Side * Side * Side> boxes;
  std::size_t index = 0;
  for (int z = 0; z < Side; ++z) {
    for (int x = 0; x < Side; ++x) {
      for (int y = Side - 1; y >= 0; --y) {
        auto& box = boxes[index++];
        box = view.project(position(x, y, z), axes);
        box.uv = {float(x), float(y), float(z), 1.f / Side};
        box.amount = blend;
        box.dispersion = gain;
      }
    }
  }
  // Equal-depth faces retain insertion order, including during a center crossing.
  std::stable_sort(boxes.begin(), boxes.end(), [](const auto& a, const auto& b) {
    return a.clip[3][3] > b.clip[3][3];
  });
  return boxes;
}

inline auto collapseBoxes(const depth::BoxView& view, double ms) {
  const auto phase = [ms](double start, double span) { return phaseAt(ms, start, span); };
  const auto cubic = [](double t) { return t * t * t; };
  const auto quadratic = [](double t) {
    return t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
  };
  const double move = 6 * (1 - cubic(1 - phase(200, 600)) - cubic(phase(800, 600)));
  const double squash = 1 - phase(800, 35);
  const double delta = .1 * (1 - squash * squash) - .2 * quadratic(phase(835, 105)) +
                       .13 * quadratic(phase(940, 140)) - .03 * quadratic(phase(1080, 170));
  const float xz = 4 * float(1 + delta), height = 4 * float(1 - delta);
  const float gain = 1 + .8 * (cubic(1 - phase(835, 415)) - cubic(squash));
  return projectGrid<3>(view, {X * xz, Y * height, Z * xz}, gridEase(phase(200, 1200)), gain,
                        [move](int x, int y, int z) {
    const Vec p{4.f * x - 4, 4.f * y - 4, 4.f * z - 4};
    const double length = std::sqrt(double(p.dot(p)));
    const double factor = length ? 1 - move / length : 1;
    return Vec{float(p.x * factor), float(p.y * factor), float(p.z * factor)};
  });
}

inline auto voxelBoxes(const depth::BoxView& view, double ms) {
  const float wipe = 1 - gridEase(ranked(ms, 600, 800, 8));
  return projectGrid<2>(view, {X * 4, Y * 4, Z * 2}, wipe, 1, [ms](int x, int y, int z) {
    const double elapsed = ms - 200 - 200 * z;
    const int rank = (z ? 9 : 13) + 2 * (1 - y) + x;
    const double phase = elapsed <= 610 ? gridEase(ranked(elapsed, 0, 600, rank)) : 0;
    const double scale = 1 + phase * (1 + .5 * z) / 3;
    return Vec{float((4 * x - 2) * scale), float((4 * y - 2) * scale), float((2 * z - 1) * scale)};
  });
}

}  // namespace qcut::transitions::camera
