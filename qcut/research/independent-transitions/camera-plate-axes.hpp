#pragma once

#include "camera-scenes.hpp"
#include "orbit-camera.hpp"

namespace qcut::transitions::camera {

// A copied quaternion goes through the scene's YXZ degree setter. Even a one-ulp
// change in the reconstructed orientation can reverse the two sides of a thin plate.
inline depth::Axes keyedPlateAxes(double pitch, double yaw, double roll) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
  const double a = std::sin(pitch * .5), b = std::sin(yaw * .5), c = std::sin(roll * .5);
  const double u = std::cos(pitch * .5), v = std::cos(yaw * .5), w = std::cos(roll * .5);
  const float x = a * v * w + u * b * c, y = u * b * w - a * v * c;
  const float z = u * v * c + a * b * w, r = u * v * w - a * b * c;
  const auto half = [](float angle) {
    if (angle < -.0001f) angle += 2 * pi;
    return float(angle / std::numbers::pi * 180) * (pi * (1.f / 360));
  };
  const float sine = 2 * (x * r - y * z);
  const float rx = half(std::abs(sine) >= .999f ? std::copysign(pi * .5f, sine) : std::asin(sine));
  // At positive pitch lock the scene stores the combined rotation as yaw.
  const float ry = sine >= .999f ? half(2 * std::atan2(y, x))
      : half(std::atan2(2 * (x * z + y * r), 1 - 2 * (x * x + y * y)));
  const float rz = sine >= .999f ? 0.f
      : half(std::atan2(2 * (x * y + z * r), 1 - 2 * (x * x + z * z)));
  const float sx = std::sin(rx), sy = std::sin(ry), sz = std::sin(rz);
  const float cx = std::cos(rx), cy = std::cos(ry), cz = std::cos(rz);
  const float qx = sx * cy * cz + cx * sy * sz, qy = cx * sy * cz - sx * cy * sz;
  const float qz = cx * cy * sz - sx * sy * cz, qw = cx * cy * cz + sx * sy * sz;
  const float norm = std::sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
  return depth::quaternionAxes(qx / norm, qy / norm, qz / norm, qw / norm);
}

}  // namespace qcut::transitions::camera
