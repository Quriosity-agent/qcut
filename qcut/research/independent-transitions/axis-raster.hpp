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

  void left(Input a, Input b, Output out, double shift) {
    const double edge = width_ - shift - .5;
    if (edge < 0 || edge != std::floor(edge)) return;
    const auto x = static_cast<std::size_t>(edge);
    const float u = center(x) + float(shift / width_);
    // A still covers u == 1. Its fractional UV wraps to the first texel.
    if (u <= 1.f) composite(a, b, out, x, u < 1.f ? width_ - 1 : 0, false);
  }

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
    if (center(x) >= seam) return composite(a, b, out, x, 0, true);
    for (std::size_t row = 0; row < out.size(); row += 4 * width_)
      std::copy_n(b.data() + row + 4 * (width_ - 1), 3, out.data() + row + 4 * x);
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

  void composite(Input a, Input b, Output out, std::size_t x, std::size_t texel, bool opaque) const {
    for (std::size_t row = 0; row < out.size(); row += 4 * width_) {
      const auto src = row + 4 * texel;
      const auto dst = row + 4 * x;
      // Both layers sample the same edge UV. The outgoing layer covers the incoming one.
      const unsigned uncovered = 255 - a[src + 3];
      // With no opaque backing, keep the host's straight-alpha sample for later compositing.
      if (uncovered && b[src + 3] != 255) continue;
      for (unsigned c = 0; c < 4; ++c) {
        const unsigned value = a[src + c] + (b[src + c] * uncovered + 127) / 255;
        out[dst + c] = static_cast<std::uint8_t>(std::min(value, 255u));
      }
      if (opaque) out[dst + 3] = 255;
    }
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
