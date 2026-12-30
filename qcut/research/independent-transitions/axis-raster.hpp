#pragma once

#include "noise-sine.hpp"
#include "sampling.hpp"
#include <algorithm>
#include <cstdint>
#include <vector>

namespace qcut::transitions {

// AEInputs for the two horizontal pushes. It gives the same bytes, but its loops vectorize.
class PushInputs {
  std::vector<std::uint8_t> a_, b_;

  static bool opaque(Pixels image) {
    std::uint8_t alpha = 255;
    for (std::size_t i = 3; i < image.size(); i += 4) alpha &= image[i];
    return alpha == 255;
  }

  // AEInputs::over without the division. The shifts give the same quotient for every pair of bytes.
  static int over(int front, int back, int alpha) {
    const int n = back * (255 - alpha) + 128;
    return std::min(255, front + ((n + (n >> 8)) >> 8));
  }

  static void composite(const std::uint8_t* a, const std::uint8_t* b, std::uint8_t* overA,
                        std::uint8_t* overB, std::size_t size) {
    for (std::size_t i = 0; i < size; i += 4) {
      const int alphaA = a[i + 3], alphaB = b[i + 3];
      for (unsigned k = 0; k < 4; ++k) {
        const int x = a[i + k], y = b[i + k];
        const int backing = over(y, over(x, x, alphaA), alphaB);
        overA[i + k] = over(x, backing, alphaA);
        overB[i + k] = over(y, backing, alphaB);
      }
    }
  }

 public:
  void prepare(Pixels& a, Pixels& b) {
    if (opaque(a) && opaque(b)) return;
    a_.resize(a.size());
    b_.resize(b.size());
    composite(a.data(), b.data(), a_.data(), b_.data(), a.size());
    a = a_;
    b = b_;
  }
};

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
