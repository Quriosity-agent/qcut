#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions::ae {

// Transform a quadrilateral into [0,1]² in homogeneous screen coordinates.
// Compute once per layout, before testing pixels against the matte.
struct CornerPin {
  using Row = std::array<float, 3>;
  Row u, v, w;

 private:
  static float det(float a, float b, float c, float d) { return std::fma(a, b, -c * d); }

  static Row cross(Row a, Row b) {
    return {det(a[1], b[2], a[2], b[1]), det(a[2], b[0], a[0], b[2]),
            det(a[0], b[1], a[1], b[0])};
  }

  static float project(const Row& row, UV p) {
    return std::fma(row[0], p.u, std::fma(row[1], p.v, row[2]));
  }

  static Row lift(UV point, float scale = 1) {
    return {point.u * scale, point.v * scale, scale};
  }

  static Row accumulate(Row row, const Row& a, const Row& b) {
    for (int i = 0; i < 3; ++i) {
      const int j = (i + 1) % 3, k = (i + 2) % 3;
      row[i] = std::fma(-a[k], b[j], std::fma(a[j], b[k], row[i]));
    }
    return row;
  }

 public:
  CornerPin(UV topLeft, UV topRight, UV bottomRight, UV bottomLeft) {
    // Barycentric weights of the fourth corner fix the perspective scales.
    // Order matters where a hard panel rim passes through a pixel center.
    const Row x = cross(lift(bottomRight), lift(topRight));
    const Row y = cross(lift(topRight), lift(bottomLeft));
    const Row z = cross(lift(bottomLeft), lift(bottomRight));
    const Row a = lift(bottomLeft, std::fma(x[1], topLeft.v, std::fma(x[0], topLeft.u, x[2])));
    const Row b = lift(bottomRight, std::fma(y[1], topLeft.v, std::fma(y[0], topLeft.u, y[2])));
    const Row c = lift(topRight, project(z, topLeft));
    v = cross(a, b);
    u = accumulate(v, a, c);
    w = accumulate(u, b, c);
  }

  // Approximate the rasterizer's 25-bit interpolation gradient on CPU.
  static double step(size_t extent) {
    int exponent;
    const auto mantissa = std::frexp(1. / extent, &exponent);
    return std::ldexp(std::floor(std::ldexp(mantissa, 25)), exponent - 25);
  }

  bool contains(UV point) const {
    const float denominator = project(w, point);
    if (denominator == 0) return false;
    const float x = project(u, point) / denominator;
    const float y = project(v, point) / denominator;
    return x >= 0 && x <= 1 && y >= 0 && y <= 1;
  }
};

#ifdef QCUT_METAL_AE_WINDOW
bool projectedPanelLabels(const Sampler&, std::span<const CornerPin>, Output);
#endif
}  // namespace qcut::transitions::ae
