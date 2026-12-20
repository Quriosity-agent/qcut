#pragma once

#include "ae-transform.hpp"
#include <vector>

namespace qcut::transitions::ae {

// Sub-ULP changes in the interpolated varyings change the shutter's jitter seed.
// Precompute the two triangles' coordinates, including the 32-pixel tile restart.
class RasterGrid {
  static double rounded(double value) {
    int exponent;
    const double mantissa = std::frexp(value, &exponent);
    return std::ldexp(std::nearbyint(std::ldexp(mantissa, 27)), exponent - 27);
  }

  static float truncate(double value) {
    const float f = float(value);
    return f > value ? std::nextafter(f, 0.f) : f;
  }

  static std::vector<std::array<float, 2>> axis(int size, double slope, bool vertical) {
    std::vector<std::array<float, 2>> result(size);
    const double step = float(rounded(slope));
    for (int tile = 0; tile < size; tile += 32) {
      const double start = float(rounded(tile * slope));
      const double reverse = float(1 + rounded((vertical ? -tile : tile - size) * slope));
      for (int i = tile; i < std::min(tile + 32, size); ++i) {
        const double delta = (i - tile + 0.5) * step;
        result[vertical ? size - i - 1 : i][0] = truncate(start + delta);
        result[i][1] = truncate(reverse + (vertical ? -delta : delta));
      }
    }
    return result;
  }

 public:
  const std::vector<std::array<float, 2>> columns, rows;

  explicit RasterGrid(const Sampler& image)
      : columns(axis(image.width, double(float(1. / (image.width * image.height))) * image.height, false)),
        rows(axis(image.height, double(float(1. / (image.width * image.height))) * image.width, true)) {}

  UV seed(std::size_t x, std::size_t y, bool inverted) const {
    const float v = rows[y][inverted];
    return {columns[x][inverted && columns[x][0] > v], v};
  }
};

}  // namespace qcut::transitions::ae
