#pragma once

#include "ae-panel-rotation.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

// These meshes expand before the model transform. Each triangle keeps
// the vertex opposite its shared diagonal fixed over a span of ten tiles.
template <class Real>
inline void undoLocalPadding(Real& u, Real& v) {
  constexpr float pad = (10.000009f - 10.f) / 20.f;
  const Real anchor = u <= v ? -4.5 : 5.5;
  u -= pad * (u - anchor);
  v -= pad * (v + anchor - 1);
}

// The local axes rotate in spin, yaw, pitch order. The camera sees both faces.
class CardProjection {
  float rightX_, rightY_, rightZ_, downX_, downY_, downZ_;
  float focal_;

 public:
  CardProjection(const panel::Rotation3D& axes, float focal)
      : rightX_(axes.x.x), rightY_(-axes.x.y), rightZ_(-axes.x.z),
        downX_(-axes.y.x), downY_(axes.y.y), downZ_(axes.y.z), focal_(focal) {}

  CardProjection(float cosine, float sine, float yaw, float pitch, float focal, float localPitch = 0)
      : focal_(focal) {
    const float cp = std::cos(pitch), sp = std::sin(pitch);
    const float ca = std::cos(yaw), sa = std::sin(yaw);
    rightX_ = ca * cosine;
    rightY_ = cp * sine + sp * sa * cosine;
    rightZ_ = sp * sine - cp * sa * cosine;
    downX_ = -ca * sine;
    downY_ = cp * cosine - sp * sa * sine;
    downZ_ = sp * cosine + cp * sa * sine;
    if (localPitch != 0) {
      const float c = std::cos(localPitch), d = std::sin(localPitch);
      const float x = downX_, y = downY_, z = downZ_;
      downX_ = c * x + d * (rightY_ * z - rightZ_ * y);
      downY_ = c * y + d * (rightZ_ * x - rightX_ * z);
      downZ_ = c * z + d * (rightX_ * y - rightY_ * x);
    }
  }

  // CPU intersection uses screen-down Y and positive depth. The camera looks down -Z.
  void cameraAxes(float width, float height, std::array<float, 4>& right,
                  std::array<float, 4>& up) const {
    right = {rightX_ * width, -rightY_ * width, -rightZ_ * width, 0};
    up = {-downX_ * height, downY_ * height, downZ_ * height, 0};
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
