#pragma once

#include "sampling.hpp"
#include <vector>

namespace qcut::transitions {

class CircleMatte {
  // Approximate the area of a texel clipped by the tangent to a cubic circle.
  static double coverage(double x, double y) {
    const double r = std::hypot(x, y);
    if (r < 315) return 255;
    if (r > 317) return 0;
    const double u = std::abs(x) / r, v = std::abs(y) / r;
    const double lo = std::min(u, v), hi = std::max(u, v);
    const double phase = 4 * lo * hi * (hi * hi - lo * lo);
    const double distance = 316.025 + 0.086 * phase * phase - r;
    const double side = std::max(0.0, (hi + lo) * 0.5 - std::abs(distance));
    const double area = side > lo ? (side - lo * 0.5) / hi : side * side / (2 * lo * hi);
    return std::nearbyint(255 * (distance > 0 ? 1 - area : area));
  }

  static std::uint8_t sample(double x, double y) {
    const double squared = x * x + y * y;
    if (squared < 313 * 313) return 255;
    if (squared > 319 * 319) return 0;
    const double left = std::floor(x - 0.5) + 0.5, top = std::floor(y - 0.5) + 0.5;
    const double dx = std::nearbyint((x - left) * 256) / 256;
    const double dy = std::nearbyint((y - top) * 256) / 256;
    auto row = [&](double t) {
      return std::lerp(coverage(left, t), coverage(left + 1, t), dx);
    };
    return static_cast<std::uint8_t>(std::nearbyint(std::lerp(row(top), row(top + 1), dy)));
  }

 public:
  static std::vector<std::uint8_t> rasterize(const Sampler& image) {
    const auto [small, large] = std::minmax(image.width, image.height);
    const double scale = 1080 / (0.6 * small + 0.4 * large);
    std::vector<std::uint8_t> result(image.width * image.height);
    for (std::size_t y = 0; y < image.height; ++y) {
      const double v = (y + 0.5 - image.height * 0.5) * scale;
      for (std::size_t x = 0; x < image.width; ++x) {
        result[y * image.width + x] = sample((x + 0.5 - image.width * 0.5) * scale, v);
      }
    }
    return result;
  }
};

}  // namespace qcut::transitions
