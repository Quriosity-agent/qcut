#pragma once

#include "ae-layers.hpp"
#include "ae-triangle.hpp"
#include "ae-warp-uv.hpp"
#include <complex>

namespace qcut::transitions::ae {

// Shared by vertex warps. The mesh is split before projection, with inset UVs.
struct FisheyePlane {
  static constexpr int columns = WarpUV::columns, rows = WarpUV::rows;

  struct Vertex {
    float x, y, weight;
    UV texture;
  };
  std::array<std::array<Vertex, columns + 1>, rows + 1> vertices{};
  std::array<std::array<bool, columns>, rows> descending{};

  // Cut equal fractions off the remaining edge. Rounding each cut to float
  // matters because the shorter of the two cell diagonals wins the split.
  template <int N>
  static std::array<float, N + 1> subdivide(float from = -1, float to = 1) {
    std::array<float, N + 1> result{};
    result.front() = from;
    result.back() = to;
    for (int i = 1; i < N; ++i) {
      const float fraction = 1.f / (N + 1 - i);
      const volatile float step = (to - result[i - 1]) * fraction;  // No FMA.
      result[i] = result[i - 1] + step;
    }
    return result;
  }

  static double lengthSquared(const Vertex& a, const Vertex& b) {
    const double x = double(a.x) - b.x, y = double(a.y) - b.y;
    return x * x + y * y;
  }

  static UV unwrap(float x, float y) {
    // Model the inset mesh in millionths of a UV unit. The conformal
    // term describes the bow and the conjugate terms capture axis skew.
    using Point = std::complex<double>;
    const Point z{x, y};
    auto offset = Point{.029, -.011} * z + Point{.049, .040};
    offset = offset * z + Point{.143, .035};
    offset = offset * z + Point{.105, 1.959};
    offset = offset * z + Point{.558, -.345};
    offset = offset * z + Point{-4.728, 1.371};
    offset = offset * z + Point{1.012, 2.657};
    offset += std::conj(z) * (Point{-.006, -.014} + .004 * std::conj(z));
    offset += Point{.009, .005} * std::norm(z);
    return {float(.5 + .4999 * x + 1e-6 * offset.real()),
            float(.5 + .4999 * y + 1e-6 * offset.imag())};
  }

  FisheyePlane() {
    const auto x = subdivide<columns>();
    const auto y = subdivide<rows>();
    constexpr float pi = 3.1415925f;
    // The four outside edges follow the perimeter. Interior columns run
    // bottom to top, and screen coordinates reverse the model's Y axis.
    for (int i = 0; i <= columns; ++i) {
      const auto column = subdivide<rows>(x[i], -x[columns - i]);
      for (int j = 0; j <= rows; ++j) {
        const float u = column[rows - j], v = i == 0 ? y[j] : -y[rows - j];
        const float weight = std::sin((.5f + .5f * u) * pi) * std::sin((.5f - .5f * v) * pi);
        vertices[j][i] = {u, v, weight, unwrap(u, v)};
      }
    }
    for (int j = 0; j < rows; ++j) {
      const auto& top = vertices[j];
      const auto& bottom = vertices[j + 1];
      for (int i = 0; i < columns; ++i)
        descending[j][i] = lengthSquared(top[i], bottom[i + 1]) < lengthSquared(top[i + 1], bottom[i]);
    }
  }
};

inline const FisheyePlane& warpGeometry() {
  static const FisheyePlane geometry;
  return geometry;
}

template <class Project, class Sample>
inline void warpPlane(const Sampler& image, Output out, Project project, Sample sample,
                      const WarpUV& texture = {}) {
  const auto& plane = warpGeometry();
  constexpr int columns = FisheyePlane::columns, rows = FisheyePlane::rows;
  std::array<std::array<MeshVertex, columns + 1>, rows + 1> grid;
  for (int j = 0; j <= rows; ++j) {
    for (int i = 0; i <= columns; ++i) {
      const auto& p = plane.vertices[j][i];
      const auto uv = project(p);
      const auto texel = texture.at(i, j, p.texture);
      grid[j][i] = {uv.u * image.width, uv.v * image.height, texel.u, texel.v};
    }
  }

  parallelRows<32768>(image, [&](int begin, int end) {
    const auto draw = [&](MeshVertex a, MeshVertex b, MeshVertex c) {
      rasterTriangle<MeshRaster::SnappedTopLeft>(image, out, a, b, c, sample, begin, end);
    };
    for (int j = 1; j <= rows; ++j) {
      const auto& top = grid[j - 1];
      const auto& bottom = grid[j];
      for (int i = 1; i <= columns; ++i) {
        if (plane.descending[j - 1][i - 1]) {
          draw(top[i - 1], top[i], bottom[i]);
          draw(top[i - 1], bottom[i], bottom[i - 1]);
        } else {
          draw(top[i - 1], top[i], bottom[i - 1]);
          draw(top[i], bottom[i], bottom[i - 1]);
        }
      }
    }
  });
}

inline void fisheye(const Sampler& image, Pixels src, Output out, float amount,
                    const WarpUV& texture = {}) {
  const float gain = std::abs(amount) <= .0001f ? 0.f :
      std::clamp(amount, -1.f, 1.f) * (amount > 0 ? .9f : .75f);
  const auto project = [&](const FisheyePlane::Vertex& p) {
    const float scale = .5f * (1 + gain * p.weight);
    return UV{.5f + scale * p.x, .5f + scale * p.y};
  };
  warpPlane(image, out, project, [&](float u, float v) { return image.sample(src, u, v); }, texture);
}

}  // namespace qcut::transitions::ae
