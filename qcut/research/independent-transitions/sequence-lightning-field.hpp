#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions {

class LightningField {
 public:
  enum class Pass { Shutter, Warp, Mask, Grain };

 private:
  Pass pass_;
  float time_ = 0;
  int begin_ = 0, side_ = 0;
  std::vector<float> values_;

  float corner(float x, float y) const {
    const auto phase = [&](float k, float l) { return std::sin(std::fma(l, y, k * x)); };
    if (pass_ == Pass::Mask)
      return .5f * std::abs(std::cos(358.5453123f * phase(62.9899f, 78.2331f)) +
                             std::cos(598.5453129f * phase(52.9893f, 48.2339f)));
    const float rate = phase(62.9898f, 78.233f);
    const float k = (pass_ == Pass::Shutter ? 45918.5453123f : 4598.5453123f) * rate;
    const float l = pass_ == Pass::Grain ? 498.5453123f * rate + 5.3f * time_
                                         : k + 10 * (pass_ == Pass::Shutter ? 1 : time_);
    return .5f * (std::cos(k) + std::cos(l));
  }

  void fill(int first, int last) {
    begin_ = first;
    side_ = last - first + 1;
    values_.resize(side_ * side_);
    ae::parallelRows<16384>(Sampler(side_, side_), [&](std::size_t begin, std::size_t end) {
      for (int y = int(begin); y < int(end); ++y)
        for (int x = 0; x < side_; ++x)
          values_[y * side_ + x] = corner(x + begin_, y + begin_);
    });
  }

 public:
  explicit LightningField(Pass pass) : pass_(pass) {
    if (pass_ == Pass::Shutter) fill(-10, 11);
    if (pass_ == Pass::Mask) fill(0, 30);
  }

  void prepare(const Sampler& plane, float time) {
    time_ = time;
    if (pass_ != Pass::Warp) return;
    // The 36.4 and 40.4 warps always share the central cells. Only a
    // sufficiently large target revisits most of the 550-unit grid.
    constexpr int first = -277, last = 275, side = last - first + 1;
    if (8 * plane.width * plane.height >= side * side) fill(first, last);
    else fill(-21, 22);
  }

  float operator()(float x, float y) const {
    const float u = std::floor(x), v = std::floor(y);
    const float p = smoothStep(0, 1, x - u), q = smoothStep(0, 1, y - v);
    const int i = int(u) - begin_, j = int(v) - begin_;
    if (i >= 0 && i + 1 < side_ && j >= 0 && j + 1 < side_) {
      const auto* a = values_.data() + j * side_ + i;
      return std::lerp(std::lerp(a[0], a[1], p), std::lerp(a[side_], a[side_ + 1], p), q);
    }
    return std::lerp(std::lerp(corner(u, v), corner(u + 1, v), p),
                     std::lerp(corner(u, v + 1), corner(u + 1, v + 1), p), q);
  }
};

}  // namespace qcut::transitions
