#pragma once

#include "ae-animated-value.hpp"
#include "ae-triangle.hpp"
#include "ae-layers.hpp"

namespace qcut::transitions::ae {

class BezierPatch {
  // Corners and their two handles, ordered from bottom left in column-major order.
  std::vector<std::array<AnimatedValue, 2>> controls_;

  static float surface(const std::array<float, 12>& p, float u, float v) {
    const float bottom = cubic(p[0], p[1], p[8], p[6], u);
    const float top = cubic(p[3], p[5], p[11], p[9], u);
    // The inner controls sum both endpoint tangents at each corner.
    const float lower = cubic(p[2], p[2] + p[1] - p[0], p[7] + p[8] - p[6], p[7], u);
    const float upper = cubic(p[4], p[4] + p[5] - p[3], p[10] + p[11] - p[9], p[10], u);
    return cubic(bottom, lower, upper, top, v);
  }

 public:
  void read(MediaArchive& archive, bool stacked = false) {
    controls_.resize(stacked ? 20 : 12);
    for (auto& point : controls_) {
      for (auto& coordinate : point) coordinate.read(archive, -8, 8);
    }
  }

  void draw(const Sampler& image, Pixels source, Output out, double time) const {
    // Adjacent patches share knots and horizontal handles across the center row.
    constexpr int indices[2][12] = {{0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 14, 16},
                                    {3, 5, 6, 7, 8, 9, 13, 15, 16, 17, 18, 19}};
    const int strips = controls_.size() == 20 ? 2 : 1;
    std::array<std::array<float, 12>, 2> x{}, y{};
    for (int k = 0; k < strips; ++k) {
      for (int i = 0; i < 12; ++i) {
        const auto& point = controls_[strips == 1 ? i : indices[k][i]];
        x[k][i] = point[0].at(time);
        y[k][i] = point[1].at(time);
      }
    }
    std::fill(out.begin(), out.end(), 0);
    constexpr int cells = 31;
    std::array<std::array<MeshVertex, cells + 1>, cells + 1> grid;
    for (int j = 0; j <= cells; ++j) {
      const float v = float(j) / cells;
      const int k = std::min(int(v * strips), strips - 1);
      const float local = v * strips - k;
      for (int i = 0; i <= cells; ++i) {
        const float u = float(i) / cells;
        grid[j][i] = {surface(x[k], u, local) * image.width,
                      (1 - surface(y[k], u, local)) * image.height, u, 1 - v};
      }
    }

    // A folded patch can cover a pixel multiple times. Keep draw order within each strip.
    const auto sample = [&](float u, float v) {
      return strips == 2 ? samplePlate(image, source, {u, v}) : image.sample(source, u, v);
    };
    const auto drawRows = [&]<MeshRaster rule>(int begin, int end) {
      for (int j = 1; j <= cells; ++j) {
        const auto& previous = grid[j - 1];
        const auto& row = grid[j];
        for (int i = 1; i <= cells; ++i) {
          rasterTriangle<rule>(image, out, previous[i - 1], previous[i], row[i - 1], sample, begin, end);
          rasterTriangle<rule>(image, out, previous[i], row[i], row[i - 1], sample, begin, end);
        }
      }
    };
    parallelRows<32768>(image, [&](int begin, int end) {
      if (strips == 2) return drawRows.template operator()<MeshRaster::SnappedTopLeft>(begin, end);
      drawRows.template operator()<MeshRaster::ExactUV>(begin, end);
    });
  }
};

}  // namespace qcut::transitions::ae
