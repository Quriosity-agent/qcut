#pragma once

#include "ae-transform.hpp"
#include <algorithm>
#include <bit>
#include <vector>

namespace qcut::transitions::ae {

// Two adjacent RGBA8 slots hold the little-endian FP32 components of one UV.
class WarpUV {
  std::vector<UV> values_;

  static float component(Pixels bytes, std::size_t i) {
    const std::uint32_t bits = bytes[i] | (bytes[i + 1] << 8) |
        (bytes[i + 2] << 16) | (std::uint32_t(bytes[i + 3]) << 24);
    return std::bit_cast<float>(bits);
  }

 public:
  static constexpr int columns = 101, rows = 51;
  static constexpr std::size_t width = 2 * (columns + 1), height = rows + 1;

  WarpUV() = default;

  explicit WarpUV(Pixels bytes) {
    if (bytes.size() != width * height * 4) throw std::runtime_error("Invalid warp grid size");
    values_.reserve((columns + 1) * (rows + 1));
    for (int j = 0; j <= rows; ++j) {
      for (int i = 0; i <= columns; ++i) {
        const auto offset = values_.size() * 8;
        UV uv{component(bytes, offset), component(bytes, offset + 4)};
        if (!uv.inside() || std::abs(uv.u - float(i) / columns) > .00025f ||
            std::abs(uv.v - float(j) / rows) > .00025f)
          throw std::runtime_error("Invalid warp grid bounds");
        values_.push_back(uv);
      }
    }
  }

  bool empty() const { return values_.empty(); }

  bool operator==(const WarpUV& other) const {
    return std::equal(values_.begin(), values_.end(), other.values_.begin(), other.values_.end(),
                      [](UV a, UV b) { return a.u == b.u && a.v == b.v; });
  }

  UV at(int i, int j, UV fallback) const {
    return empty() ? fallback : values_[j * (columns + 1) + i];
  }
};

}  // namespace qcut::transitions::ae
