#pragma once

#include <cmath>
#include <numbers>

namespace qcut::transitions::ae::panel {

struct Vector {
  float x, y, z;
  Vector operator*(float k) const { return {x*k, y*k, z*k}; }
  Vector operator+(Vector v) const { return {x+v.x, y+v.y, z+v.z}; }
};

// Local quaternion and world-matrix products round each multiply before
// accumulation. Contraction moves silhouettes at grazing angles.
struct Rotation3D {
  Vector x, y, z;
  Vector apply(Vector v) const {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
    return {x.x*v.x + y.x*v.y + z.x*v.z, x.y*v.x + y.y*v.y + z.y*v.z,
            x.z*v.x + y.z*v.y + z.z*v.z};
  }
  Rotation3D append(const Rotation3D& r) const { return {apply(r.x), apply(r.y), apply(r.z)}; }

  // AE spin is an additional rotation about the panel's oriented normal.
  struct Quaternion {
    float x, y, z, w;

    static Quaternion axis(Vector axis, double degrees) {
      const float angle = float(degrees * (std::numbers::pi / 180)) * .5f;
      const float scale = std::sin(angle);
      return {axis.x * scale, axis.y * scale, axis.z * scale, std::cos(angle)};
    }
    Quaternion operator*(Quaternion q) const {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
      return {w*q.x + x*q.w + y*q.z - z*q.y, w*q.y + y*q.w + z*q.x - x*q.z,
              w*q.z + z*q.w + x*q.y - y*q.x, w*q.w - x*q.x - y*q.y - z*q.z};
    }
    Rotation3D rotation() const {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
      return {{1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)},
              {2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x)},
              {2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)}};
    }
  };

  static Rotation3D euler(float pitch, float yaw, float roll, float spin = 0) {
    const auto basis = Quaternion::axis({1, 0, 0}, pitch) * Quaternion::axis({0, 1, 0}, yaw)
                     * Quaternion::axis({0, 0, 1}, roll);
    return (Quaternion::axis(basis.rotation().z, spin) * basis).rotation();
  }
};

}  // namespace qcut::transitions::ae::panel
