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
  return depth::keyedAxes(x, y, z, r);
}

}  // namespace qcut::transitions::camera
