#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <initializer_list>
#include <optional>
#include <span>
#include <stdexcept>
#include <utility>
#include <vector>

namespace qcut::transitions::ae {

inline double cubic(double a, double b, double c, double d, double t) {
  const double s = 1 - t;
  return a * (s * s * s) + 3 * b * (s * s) * t + 3 * c * s * (t * t) + d * (t * t * t);
}

struct Easing {
  double x1, y1, x2, y2;

  double sample(double fraction, double end = 1) const {
    // The exporter's time solver stops below a 0.001 parameter interval.
    // A diagonal curve still goes through this quantized inverse.
    double lo = 0, hi = 1;
    for (int bit = 0; bit < 10; ++bit) {
      const double t = (lo + hi) * 0.5;
      if (cubic(0, x1, x2, 1, t) > fraction) hi = t;
      else lo = t;
    }
    return cubic(0, y1, y2, end, (lo + hi) * 0.5);
  }
};

template<std::size_t N>
using Point = std::array<double, N>;

template<std::size_t N>
class MotionPath {
  static constexpr std::size_t steps = 200;
  static constexpr double epsilon = 1e-6;
  std::array<Point<N>, 4> points_;
  std::array<double, steps + 1> distance_{};

  // For a constant spatial scale the native distance table can extrapolate far
  // past the last knot. Keep the exporter's order of operations in that case.
  static double spatialCubic(double a, double b, double c, double d, double t) {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    const double s = 1 - t;
    return a * (s * s * s) + 3 * b * (s * s) * t + 3 * c * s * (t * t) + d * (t * t * t);
  }

  Point<N> point(double parameter) const {
    if constexpr (N == 1) {
      return {spatialCubic(points_[0][0], points_[1][0], points_[2][0], points_[3][0], parameter)};
    }
    Point<N> result;
    for (std::size_t i = 0; i < N; ++i) {
      result[i] = cubic(points_[0][i], points_[1][i], points_[2][i], points_[3][i], parameter);
    }
    return result;
  }

 public:
  MotionPath(Point<N> from, Point<N> outgoing, Point<N> incoming, Point<N> to,
             double distanceScale = 1)
      : points_{from, outgoing, incoming, to} {
    static_assert(N >= 1 && N <= 3);
    auto previous = from;
    for (std::size_t i = 1; i <= steps; ++i) {
      const auto current = point(double(i) / steps);
      double squared = 0;
      for (std::size_t axis = 0; axis < N; ++axis) {
        const double delta = current[axis] - previous[axis];
        squared += delta * delta;
      }
      distance_[i] = distance_[i - 1] + std::sqrt(squared) * distanceScale;
      previous = current;
    }
    const double length = distance_.back() + epsilon;
    for (auto& value : distance_) value /= length;
  }

  Point<N> sample(double progress) const {
    if (progress <= 0) return points_.front();
    if (progress >= 1) return points_.back();
    const auto right = std::lower_bound(distance_.begin() + 1, distance_.end() - 1, progress);
    const double left = *(right - 1);
    if constexpr (N == 1) {
      const auto step = right - distance_.begin() - 1;
      return point(double(step) / steps + (1. / steps) * (progress - left) / (*right - left + epsilon));
    }
    const double fraction = (progress - left) / (*right - left + epsilon);
    return point((double(right - distance_.begin() - 1) + fraction) / steps);
  }
};

template<std::size_t N>
struct Segment {
  double start, end;
  Point<N> from, to;
  Easing easing;
  bool hold = false;
  std::optional<std::array<Easing, N>> axes = std::nullopt;
  std::optional<MotionPath<N>> path = std::nullopt;
  bool additive = false;

  Point<N> sample(double seconds) const {
    if (hold) return from;
    const double t = (seconds - start) / (end - start);
    if (path) return path->sample(easing.sample(t));
    Point<N> result;
    for (std::size_t i = 0; i < N; ++i) {
      const auto& curve = axes ? (*axes)[i] : easing;
      if (additive) {
        result[i] = from[i] + curve.sample(t, 0);
      } else {
        const double p = curve.sample(t);
        result[i] = from[i] * (1 - p) + to[i] * p;
      }
    }
    return result;
  }
};

template<std::size_t N>
class Track {
  std::vector<Segment<N>> keys_;

 public:
  explicit Track(std::initializer_list<Segment<N>> keys)
      : Track(std::vector<Segment<N>>(keys)) {}

  explicit Track(std::vector<Segment<N>> keys) : keys_(std::move(keys)) {
    if (keys_.empty()) throw std::invalid_argument("Empty AE track");
    for (std::size_t i = 0; i < keys_.size(); ++i) {
      const auto& key = keys_[i];
      if (!std::isfinite(key.start) || !std::isfinite(key.end) ||
          key.end <= key.start || (i && keys_[i - 1].end > key.start)) {
        throw std::invalid_argument("Invalid or overlapping AE intervals");
      }
      if ((key.path && key.axes) || (key.additive && (N != 1 || key.from != key.to))) {
        throw std::invalid_argument("Invalid AE interpolation mode");
      }
    }
  }

  std::span<const Segment<N>> segments() const { return keys_; }

  // Half-open segments, no extrapolation across gaps. Seeking does not
  // depend on which frame was evaluated last.
  std::optional<Point<N>> at(double seconds) const {
    if (!std::isfinite(seconds)) throw std::invalid_argument("Invalid AE time");
    if (seconds < keys_.front().start) return keys_.front().from;
    if (seconds >= keys_.back().end) return keys_.back().to;
    const auto key = std::upper_bound(keys_.begin(), keys_.end(), seconds,
        [](double time, const auto& segment) { return time < segment.end; });
    if (seconds < key->start) return std::nullopt;
    return key->sample(seconds);
  }
};

}  // namespace qcut::transitions::ae

namespace qcut {
namespace ae = transitions::ae;
}
