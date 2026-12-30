#pragma once

#include "sampling.hpp"
#include <vector>

namespace qcut::transitions {

class AEInputs {
  std::vector<std::uint8_t> foreground_, background_;

  // The shifts divide by 255 and round to nearest, exactly for every pair of bytes.
  static int over(int front, int back, int alpha) {
    const int n = back * (255 - alpha) + 128;
    return std::min(255, front + ((n + (n >> 8)) >> 8));
  }

  static int backing(int x, int y, int alphaA, int alphaB) {
    return over(y, over(x, x, alphaA), alphaB);
  }

  // Spans by value let the loop vectorize. The inputs may be spans from an earlier call. If b is
  // this foreground, its alpha changes with the last channel, so the last step reads it again.
  static void composite(Pixels a, Pixels b, Output foreground, Output background) {
    for (std::size_t i = 0; i < a.size(); i += 4) {
      const int alphaA = a[i + 3], alphaB = b[i + 3];
      for (unsigned k = 0; k < 4; ++k) {
        const int x = a[i + k], y = b[i + k];
        const int base = backing(x, y, alphaA, alphaB);
        foreground[i + k] = over(x, base, alphaA);
        background[i + k] = over(y, base, b[i + 3]);
      }
    }
  }

 public:
  static bool opaque(Pixels image) {
    // Each block vectorizes, and the scan still ends close to the first translucent pixel.
    constexpr std::size_t block = 4096;
    for (std::size_t start = 3; start < image.size(); start += block) {
      const auto end = std::min(image.size(), start + block);
      std::uint8_t alpha = 255;
      for (std::size_t i = start; i < end; i += 4) alpha &= image[i];
      if (alpha != 255) return false;
    }
    return true;
  }

  // The bridge first draws A over A, then B on that same RGBA8 target.
  // Each input is drawn over the resulting backing before the effect runs.
  static void drawBacking(Pixels a, Pixels b, Output out) {
    for (std::size_t i = 0; i < a.size(); i += 4) {
      for (unsigned k = 0; k < 4; ++k)
        out[i + k] = backing(a[i + k], b[i + k], a[i + 3], b[i + 3]);
    }
  }

  bool prepare(Pixels& a, Pixels& b) {
    if (opaque(a) && opaque(b)) return true;
    foreground_.resize(a.size());
    background_.resize(b.size());
    composite(a, b, foreground_, background_);
    a = foreground_;
    b = background_;
    return false;
  }
};

}  // namespace qcut::transitions
