#pragma once

#include "ae-animated-value.hpp"
#include "ae-triangle.hpp"

namespace qcut::transitions::ae {

class BezierPatch {
  // Corners and their two handles, ordered from bottom left in column-major order.
  std::array<std::array<AnimatedValue, 2>, 12> controls_;

  static float surface(const std::array<float, 12>& p, float u, float v) {
    const float bottom = cubic(p[0], p[1], p[8], p[6], u);
    const float top = cubic(p[3], p[5], p[11], p[9], u);
    // The inner controls sum both endpoint tangents at each corner.
    const float lower = cubic(p[2], p[2] + p[1] - p[0], p[7] + p[8] - p[6], p[7], u);
    const float upper = cubic(p[4], p[4] + p[5] - p[3], p[10] + p[11] - p[9], p[10], u);
    return cubic(bottom, lower, upper, top, v);
  }

 public:
  void read(MediaArchive& archive) {
    for (auto& point : controls_) {
      for (auto& coordinate : point) coordinate.read(archive, -8, 8);
    }
  }

  void draw(const Sampler& image, Pixels source, Output out, double time) const {
    std::array<float, 12> x{}, y{};
    for (std::size_t i = 0; i < controls_.size(); ++i) {
      x[i] = controls_[i][0].at(time);
      y[i] = controls_[i][1].at(time);
    }
    std::fill(out.begin(), out.end(), 0);
    constexpr int cells = 31;
    std::array<MeshVertex, cells + 1> row{}, previous{};
    const auto sample = [&](float u, float v) { return image.sample(source, u, v); };
    for (int j = 0; j <= cells; ++j) {
      const float v = float(j) / cells;
      for (int i = 0; i <= cells; ++i) {
        const float u = float(i) / cells;
        row[i] = {surface(x, u, v) * image.width, (1 - surface(y, u, v)) * image.height, u, 1 - v};
        if (i && j) {
          rasterTriangle(image, out, previous[i - 1], previous[i], row[i - 1], sample);
          rasterTriangle(image, out, previous[i], row[i], row[i - 1], sample);
        }
      }
      previous.swap(row);
    }
  }
};

}  // namespace qcut::transitions::ae
