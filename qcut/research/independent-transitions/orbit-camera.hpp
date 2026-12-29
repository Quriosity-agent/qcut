#pragma once

#include "box-projection.hpp"

namespace qcut::transitions::depth {

class OrbitCamera {
  Vec scale_{1, 1, 1};

  static float length(Vec v) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
    return std::sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  }

  static Vec unit(Vec v, float s) { return {v.x / s, v.y / s, v.z / s}; }

  // On the orbit the largest component is either w (forward) or y (reverse).
  static Axes rotation(Vec x, Vec y, Vec z) {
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
    return {{1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy + qz * w), 2 * (qx * qz - qy * w)},
            {2 * (qx * qy - qz * w), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qx * w)},
            {2 * (qx * qz + qy * w), 2 * (qy * qz - qx * w), 1 - 2 * (qx * qx + qy * qy)}};
  }

 public:
  BoxView aim(Vec eye) {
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
    const auto axes = rotation(x, y, unit(z, sz));
    scale_ = {length(axes.x * sx), length(axes.y * sy), length(axes.z * sz)};
    return {eye, axes};
  }
};

}  // namespace qcut::transitions::depth
