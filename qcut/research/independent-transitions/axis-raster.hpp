#pragma once

#include "noise-sine.hpp"
#include <algorithm>
#include <cstdint>
#include <vector>

namespace qcut::transitions {

class HorizontalRaster {
  using Input = std::span<const std::uint8_t>;
  using Output = std::span<std::uint8_t>;

 public:
  HorizontalRaster(std::size_t width, std::size_t height) : width_(width), height_(height) {}

  void left(Input a, Output out, double shift) {
    const double edge = width_ - shift - .5;
    if (edge < 0 || edge != std::floor(edge)) return;
    const auto x = static_cast<std::size_t>(edge);
    const float u = center(x) + float(shift / width_);
    // A still covers u == 1. Its fractional UV wraps to the first texel.
    if (u <= 1.f) copy(a, out, x, u < 1.f ? width_ - 1 : 0);
  }

  void right(Input a, Input b, Output out, float seam) {
    const auto x = static_cast<std::size_t>(seam * width_);
    if (x >= width_ || (x + .5f) / width_ != seam) return;
    if (center(x) >= seam) return copy(a, out, x, 0);
    copy(b, out, x, width_ - 1);
  }

 private:
  float center(std::size_t x) {
    // Transposing the viewport preserves the one-ULP rounding of horizontal UVs.
    if (centers_.empty()) {
      centers_.resize(width_);
      textureRows(centers_, height_);
    }
    return centers_[x];
  }

  // The shader samples one composited image here too. The push has already written the alpha.
  void copy(Input image, Output out, std::size_t x, std::size_t texel) const {
    for (std::size_t row = 0; row < out.size(); row += 4 * width_)
      std::copy_n(image.data() + row + 4 * texel, 3, out.data() + row + 4 * x);
  }

  std::size_t width_, height_;
  std::vector<float> centers_;
};

}  // namespace qcut::transitions
