#pragma once

#include "ae-keyframes.hpp"

namespace qcut::transitions::ae {

// Monotone exports split overshooting eases at the turning points. Inverting
// the time cubic separately on either side changes the ten-step sample.
inline std::optional<Segment<1>> joinEasing(const Segment<1>& a, const Segment<1>& b) {
  if (a.hold || b.hold || a.path || b.path || a.axes || b.axes || a.additive || b.additive ||
      a.end != b.start || a.to != b.from || a.from == b.to) return std::nullopt;
  const auto& p = a.easing;
  const auto& q = b.easing;
  if (std::abs(p.y2 - 1) > 1e-10 || std::abs(q.y1) > 1e-10) return std::nullopt;
  if ((a.to[0] - a.from[0]) * (b.to[0] - b.from[0]) >= 0) return std::nullopt;
  // Ratios of the two tangent lengths recover the subdivision parameter.
  const double left = (a.end - a.start) * (1 - p.x2);
  const double right = (b.end - b.start) * q.x1;
  if (left <= 0 || right <= 0) return std::nullopt;
  const double t = left / (left + right), s = 1 - t;
  if (std::min(t, s) < 1e-6) return std::nullopt;

  Easing merged{};
  const auto recover = [&](double m, double a1, double a2, double b1, double b2,
                           double& first, double& second) {
    first = m * a1 / t;
    second = 1 - (1 - m) * (1 - b2) / s;
    const double l = 2 * t * s * first + t * t * second;
    const double r = s * s * first + 2 * s * t * second + t * t;
    return std::abs(l - m * a2) < 1e-9 && std::abs(r - (m + (1 - m) * b1)) < 1e-9 &&
           std::abs(l * s + r * t - m) < 1e-9;
  };
  const double x = (a.end - a.start) / (b.end - a.start);
  const double y = (a.to[0] - a.from[0]) / (b.to[0] - a.from[0]);
  if (!recover(x, p.x1, p.x2, q.x1, q.x2, merged.x1, merged.x2) ||
      !recover(y, p.y1, p.y2, q.y1, q.y2, merged.y1, merged.y2) ||
      merged.x1 < 0 || merged.x1 > 1 || merged.x2 < 0 || merged.x2 > 1)
    return std::nullopt;
  return Segment<1>{a.start, b.end, a.from, b.to, merged};
}

inline std::optional<Track<1>> restoreSplitEasing(std::span<const Segment<1>> keys) {
  if (keys.size() < 2) return std::nullopt;
  std::vector<Segment<1>> result;
  result.reserve(keys.size());
  for (const auto& key : keys) {
    if (!result.empty()) {
      if (auto whole = joinEasing(result.back(), key)) {
        result.back() = *whole;
        continue;
      }
    }
    result.push_back(key);
  }
  if (result.size() == keys.size()) return std::nullopt;
  return Track<1>(std::move(result));
}

}  // namespace qcut::transitions::ae
