#pragma once

#include "sampling.hpp"
#include <utility>
#include <vector>

namespace qcut::transitions::ae {

inline Color applyMatte(Color layer, std::uint8_t coverage) {
  for (auto& value : layer) value *= coverage / 255.f;
  return layer;
}

template<class Sample>
std::vector<std::uint8_t> rasterize(const Sampler& image, double scale, Sample sample) {
  std::vector<std::uint8_t> result(image.width * image.height);
  for (std::size_t y = 0; y < image.height; ++y) {
    const double v = (y + 0.5 - image.height * 0.5) * scale;
    for (std::size_t x = 0; x < image.width; ++x) {
      result[y * image.width + x] = sample((x + 0.5 - image.width * 0.5) * scale, v);
    }
  }
  return result;
}

// Intersect hard vertical wipes at pixel centers before filtering the masked layer.
struct RowMask {
  std::size_t begin, end;
  float edge = 0, limit = 0;

  static RowMask between(std::size_t height, double top, double bottom, bool flipped = false) {
    if (!(0 <= top && top <= bottom && bottom <= 1)) {
      throw std::invalid_argument("Invalid AE wipe bounds");
    }
    const auto cut = [height](double limit) {
      const double center = height * limit - 0.5;
      const bool tie = std::abs(center - std::round(center)) < 1e-10;
      return std::pair{std::size_t(tie ? std::round(center) : std::ceil(center)), tie};
    };
    const auto [start, topTie] = cut(top);
    const auto [stop, bottomTie] = cut(bottom);
    const bool testLast = flipped && bottomTie && top < bottom;
    return {start, stop + testLast, topTie ? float(top) : 0.f,
            testLast ? float(1 - bottom) : 0.f};
  }

  // The signed sine of a single-precision half turn clips a partial scanline.
  static constexpr float tilt = 8.742277657e-8f;

  bool covers(float u, float v, bool incoming) const {
    return std::fma(u - 0.5f, incoming ? tilt : -tilt, 0.5f - v) > edge - 0.5f;
  }
};

}  // namespace qcut::transitions::ae
