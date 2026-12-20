#pragma once

#include "sampling.hpp"
#include <vector>

namespace qcut::transitions {

class AEInputs {
  std::vector<std::uint8_t> foreground_, background_;

  static int over(int front, int back, int alpha) {
    return std::min(255, front + (back * (255 - alpha) + 127) / 255);
  }

  static int backing(int x, int y, int alphaA, int alphaB) {
    return over(y, over(x, x, alphaA), alphaB);
  }

  static bool opaque(Pixels image) {
    for (std::size_t i = 3; i < image.size(); i += 4) {
      if (image[i] != 255) return false;
    }
    return true;
  }

 public:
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
    for (std::size_t i = 0; i < a.size(); i += 4) {
      for (unsigned k = 0; k < 4; ++k) {
        const int x = a[i + k], y = b[i + k];
        const int base = backing(x, y, a[i + 3], b[i + 3]);
        foreground_[i + k] = over(x, base, a[i + 3]);
        background_[i + k] = over(y, base, b[i + 3]);
      }
    }
    a = foreground_;
    b = background_;
    return false;
  }
};

}  // namespace qcut::transitions
