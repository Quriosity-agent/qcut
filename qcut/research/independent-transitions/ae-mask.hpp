#pragma once

#include "sampling.hpp"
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

  static RowMask between(std::size_t height, double top, double bottom) {
    if (!(0 <= top && top <= bottom && bottom <= 1)) {
      throw std::invalid_argument("Invalid AE wipe bounds");
    }
    const auto cut = [height](double edge) {
      return std::size_t(std::floor(edge * height + 0.5));
    };
    return {cut(top), cut(bottom)};
  }

  bool contains(std::size_t y) const { return y >= begin && y < end; }
};

}  // namespace qcut::transitions::ae
