#pragma once

#include "ae-transform.hpp"

namespace qcut::transitions::ae {

// The local axes rotate in spin, yaw, pitch order. The camera sees both faces.
class CardProjection {
  float rightX_, rightY_, rightZ_, downX_, downY_, downZ_;
  float focal_;

 public:
  CardProjection(float cosine, float sine, float yaw, float pitch, float focal)
      : focal_(focal) {
    const float cp = std::cos(pitch), sp = std::sin(pitch);
    const float ca = std::cos(yaw), sa = std::sin(yaw);
    rightX_ = ca * cosine;
    rightY_ = cp * sine + sp * sa * cosine;
    rightZ_ = sp * sine - cp * sa * cosine;
    downX_ = -ca * sine;
    downY_ = cp * cosine - sp * sa * sine;
    downZ_ = sp * cosine + cp * sa * sine;
  }

  // x,y are offsets from the optical center. dx,dy are offsets from the card pivot.
  bool intersect(float x, float y, float dx, float dy, float& px, float& py) const {
    const float u = x / focal_, v = y / focal_;
    const float ax = rightX_ - u * rightZ_, ay = rightY_ - v * rightZ_;
    const float bx = downX_ - u * downZ_, by = downY_ - v * downZ_;
    const float denom = ax * by - ay * bx;
    if (std::abs(denom) < 1e-7f) return false;
    px = (dx * by - dy * bx) / denom;
    py = (dy * ax - dx * ay) / denom;
    return focal_ + px * rightZ_ + py * downZ_ > 0;
  }
};

}  // namespace qcut::transitions::ae
