#pragma once

#include "box-projection.hpp"
#include <numbers>

namespace qcut::transitions::depth {

enum class RotationPath { Direct, KeyedYaw, KeyedPitch, ScriptYaw, KeyedEuler };

inline Axes quaternionAxes(float qx, float qy, float qz, float w) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
  return {{1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy + qz * w), 2 * (qx * qz - qy * w)},
          {2 * (qx * qy - qz * w), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qx * w)},
          {2 * (qx * qz + qy * w), 2 * (qy * qz - qx * w), 1 - 2 * (qx * qx + qy * qy)}};
}

// The script degree setter and a quaternion assignment are distinct paths.
// Only the latter first resolves the pitch singularity and wraps negative angles.
inline Axes degreeAxes(float pitch, float yaw, float roll) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
  constexpr float halfRadians = pi * (1.f / 360);
  const float a = pitch * halfRadians, b = yaw * halfRadians, c = roll * halfRadians;
  const float sx = std::sin(a), sy = std::sin(b), sz = std::sin(c);
  const float cx = std::cos(a), cy = std::cos(b), cz = std::cos(c);
  const float qx = sx * cy * cz + cx * sy * sz, qy = cx * sy * cz - sx * cy * sz;
  const float qz = cx * cy * sz - sx * sy * cz, qw = cx * cy * cz + sx * sy * sz;
  const float norm = std::sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
  return quaternionAxes(qx / norm, qy / norm, qz / norm, qw / norm);
}

inline Axes keyedAxes(float x, float y, float z, float w) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
  const auto degrees = [](float angle) {
    if (angle < -.0001f) angle += 2 * pi;
    return float(angle / std::numbers::pi * 180);
  };
  const float pitch = 2 * (x * w - y * z);
  if (std::abs(pitch) >= .999f) {
    const float yaw = std::atan2(2 * (y * w - x * z), 1 - 2 * (y * y + z * z));
    return degreeAxes(degrees(std::copysign(pi * .5f, pitch)), degrees(yaw), 0);
  }
  const float yaw = std::atan2(2 * (x * z + y * w), 1 - 2 * (x * x + y * y));
  const float roll = std::atan2(2 * (x * y + z * w), 1 - 2 * (x * x + z * z));
  return degreeAxes(degrees(std::asin(pitch)), degrees(yaw), degrees(roll));
}

class OrbitCamera {
  Vec scale_{1, 1, 1};
  BoxView pose_{};

  static float length(Vec v) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
    return std::sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  }

  static Vec unit(Vec v, float s) { return {v.x / s, v.y / s, v.z / s}; }

  static void roundTripAngle(float& axis, float& w) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
    // A keyed angle is read back in radians, then assigned through the degree setter.
    float angle = std::atan2(2 * axis * w, 1 - 2 * axis * axis);
    if (angle < -.0001f) angle += 2 * pi;
    const float degrees = float(angle / std::numbers::pi * 180);
    const float half = degrees * (pi * (1.f / 360));
    axis = std::sin(half);
    w = std::cos(half);
    const float length = std::sqrt(axis * axis + w * w);
    axis /= length;
    w /= length;
  }

  // On the orbit the largest component is either w (forward) or y (reverse).
  static Axes rotation(Vec x, Vec y, Vec z, RotationPath path) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
    const float trace = x.x + y.y + z.z;
    const float root = std::sqrt((trace > 0 ? trace : y.y - z.z - x.x) + 1);
    const float k = .5f / root;
    float qx = (trace > 0 ? y.z - z.y : x.y + y.x) * k;
    float qy = trace > 0 ? (z.x - x.z) * k : root * .5f;
    float qz = (trace > 0 ? x.y - y.x : y.z + z.y) * k;
    float w = trace > 0 ? root * .5f : (z.x - x.z) * k;
    const float norm = std::sqrt(qx * qx + qy * qy + qz * qz + w * w);
    qx /= norm;
    qy /= norm;
    qz /= norm;
    w /= norm;
    if (path == RotationPath::KeyedEuler) return keyedAxes(qx, qy, qz, w);
    if (path == RotationPath::KeyedYaw) roundTripAngle(qy, w);
    if (path == RotationPath::KeyedPitch) roundTripAngle(qx, w);
    if (path == RotationPath::ScriptYaw) {
      // The script reads float degrees, then writes a double-precision yaw as a quaternion.
      const float degrees = std::atan2(2 * qy * w, 1 - 2 * qy * qy) * (180.f / pi);
      const double half = degrees * (std::numbers::pi / 360);
      qy = std::sin(half);
      w = std::cos(half);
    }
    return quaternionAxes(qx, qy, qz, w);
  }

 public:
  Vec eye() const { return pose_.eye; }

  BoxView move(Vec eye) {
    pose_.eye = eye;
    return pose_;
  }

  BoxView aim(Vec eye, RotationPath path = RotationPath::Direct) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
    // Look-at preserves the axis lengths of the preceding transform. The
    // vertical axis is orthogonalized first, even for a nominally unit scale.
    Vec z = unit(eye, length(eye));
    const Vec right{eye.z, 0, -eye.x};
    Vec x = unit(right, length(right));
    Vec y{z.y * x.z, z.z * x.x - z.x * x.z, -z.y * x.x};
    x = x * scale_.x;
    y = y * scale_.y;
    z = z * scale_.z;
    const float sy = length(y);
    y = unit(y, sy);
    x = x - y * BoxView::dot(y, x);
    const float sx = length(x);
    x = unit(x, sx);
    z = z - y * BoxView::dot(y, z);
    z = z - x * BoxView::dot(x, z);
    const float sz = length(z);
    const auto axes = rotation(x, y, unit(z, sz), path);
    scale_ = {length(axes.x * sx), length(axes.y * sy), length(axes.z * sz)};
    pose_ = {eye, axes};
    return pose_;
  }
};

class OrbitHistory {
  OrbitCamera camera_;
  std::size_t intervals_, next_ = 1;

 public:
  explicit OrbitHistory(std::size_t intervals) : intervals_(intervals) {}

  template <class Sample>
  BoxView at(double p, Sample sample) {
    const double frame = std::round(p * intervals_);
    if (!intervals_ || std::abs(p * intervals_ - frame) > 1e-8 || frame < 1) {
      OrbitCamera fresh;
      return sample(fresh, p);
    }

    // Seek by replaying only the camera updates. Frame zero bypasses the transition.
    const auto target = std::size_t(frame);
    if (target < next_) {
      camera_ = {};
      next_ = 1;
    }
    while (next_ < target) {
      sample(camera_, double(next_) / intervals_);
      ++next_;
    }
    next_ = target + 1;
    return sample(camera_, p);
  }
};

template <BoxView (*sample)(OrbitCamera&, double)>
class OrbitTrack {
  OrbitHistory history_;

 public:
  explicit OrbitTrack(std::size_t intervals) : history_(intervals) {}
  BoxView at(double p) { return history_.at(p, sample); }
};

}  // namespace qcut::transitions::depth
