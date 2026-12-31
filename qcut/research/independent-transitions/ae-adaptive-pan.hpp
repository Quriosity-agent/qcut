#pragma once

#include "ae-animated-value.hpp"

namespace qcut::transitions::ae {

// Earlier packs split a zero-tangent return into two monotone segments. The
// exporter's ten-step time inversion runs once on the unsplit cubic.
inline std::optional<Segment<1>> joinPanReturn(const Segment<1>& a, const Segment<1>& b) {
  if (a.hold || b.hold || a.end != b.start || a.from != b.to || a.to != b.from || a.from == a.to)
    return std::nullopt;
  const auto close = [](double x, double y) { return std::abs(x - y) < 1e-10; };
  const auto& p = a.easing;
  const auto& q = b.easing;
  // With only a second handle displacement, the extremum is at parameter
  // 2/3, where the height is 4/9 of that displacement.
  if (!close(p.y1, 0) || !close(p.y2, 1) || !close(q.y1, 0) || !close(q.y2, .25))
    return std::nullopt;
  const double mid = (a.end - a.start) / (b.end - a.start);
  const double x1 = 1.5 * mid * p.x1, x2 = 1 - 3 * (1 - mid) * (1 - q.x2);
  if (!(x1 >= 0 && x1 <= x2 && x2 <= 1) ||
      !close(mid, cubic(0, x1, x2, 1, 2. / 3)) ||
      !close(mid * p.x2, (4 * x1 + 4 * x2) / 9) ||
      !close(mid + (1 - mid) * q.x1, (x1 + 4 * x2 + 4) / 9))
    return std::nullopt;
  const double offset = 2.25 * (a.to[0] - a.from[0]);
  if (offset < -1 || offset > 2) return std::nullopt;
  Segment<1> result{a.start, b.end, a.from, b.to, {x1, 0, x2, offset}};
  result.additive = true;
  return result;
}

class PanTrack {
  AnimatedValue value_;
  std::vector<Segment<1>> returns_;

 public:
  void read(MediaArchive& archive, bool offsets, bool legacy) {
    value_.read(archive, -16, 16, offsets, AnimatedValue::Spatial::None, offsets);
    returns_.clear();
    if (!legacy) return;
    const auto keys = value_.segments();
    for (std::size_t i = 1; i < keys.size(); ++i) {
      if (auto joined = joinPanReturn(keys[i - 1], keys[i])) {
        returns_.push_back(std::move(*joined));
        ++i;
      }
    }
  }

  float at(double t) const {
    for (const auto& key : returns_) {
      if (t >= key.start && t < key.end) return key.sample(t)[0];
    }
    return value_.at(t);
  }
};

}  // namespace qcut::transitions::ae
