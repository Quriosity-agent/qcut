#pragma once

#include "ae-transform.hpp"
#include <vector>

namespace qcut::transitions::ae {

// Sub-ULP changes in the interpolated varyings change the shutter's jitter seed.
// Precompute the two triangles' coordinates, including the 32-pixel tile restart.
class RasterGrid {
  // Approximate the two rounding steps seen in the Apple GPU varying probes.
  static double rounded(double value, int bits = 27) {
    int exponent;
    const double mantissa = std::frexp(value, &exponent);
    const auto extended = std::nearbyint(std::ldexp(mantissa, bits + 2));
    return std::ldexp(std::round(extended * 0.25), exponent - bits);
  }

  static double even(double value, int bits) {
    int exponent;
    const double mantissa = std::frexp(value, &exponent);
    return std::ldexp(std::nearbyint(std::ldexp(mantissa, bits)), exponent - bits);
  }

  static float reverseOrigin(double offset) {
    if (std::abs(offset) >= 0.5) return float(1 + rounded(offset));
    return float(even(even(1 + even(offset, 27), 30), 28));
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
      const double reverse = reverseOrigin((vertical ? -tile : tile - size) * slope);
      for (int i = tile; i < std::min(tile + 32, size); ++i) {
        const double delta = (i - tile + 0.5) * step;
        result[vertical ? size - i - 1 : i][0] = truncate(start + delta);
        result[i][1] = truncate(reverse + (vertical ? -delta : delta));
      }
    }
    return result;
  }

  static double inverseArea(const Sampler& image) {
    return even(even(1. / (image.width * image.height), 28), 25);
  }

 public:
  const std::vector<std::array<float, 2>> columns, rows;

  explicit RasterGrid(const Sampler& image)
      : columns(axis(image.width, inverseArea(image) * image.height, false)),
        rows(axis(image.height, inverseArea(image) * image.width, true)) {}

  // UV probes show 32-pixel tiles with guard bits in setup and truncation within
  // each tile. Approximate that raster precision once per axis, outside the pixel pass.
  static std::vector<float> risingAxis(std::size_t length, std::size_t across) {
    const double step = even(1. / (length * across), 25) * across;
    const auto setup = [](double value) { return float(even(even(value, 31), 27)); };
    const float delta = setup(step);
    std::vector<float> axis(length);
    for (std::size_t start = 0; start < length; start += 32) {
      const float origin = setup(start * step);
      for (auto i = start; i < std::min(length, start + 32); ++i) {
        const double value = origin + (i - start + .5) * delta;
        axis[i] = truncate(value);
      }
    }
    return axis;
  }

  UV seed(std::size_t x, std::size_t y, bool inverted) const {
    const float v = rows[y][inverted];
    return {columns[x][inverted && columns[x][0] > v], v};
  }
};

}  // namespace qcut::transitions::ae
