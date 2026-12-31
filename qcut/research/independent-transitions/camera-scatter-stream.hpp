#pragma once

#include <algorithm>
#include <cstdint>

namespace qcut::transitions::camera {

// A project stores one identity per cut. Replaying from that seed makes seeks
// independent of render order, resolution and how the clip is streamed.
class ScatterStream {
  std::uint32_t state_;

 public:
  static constexpr std::uint32_t defaultSeed = 27;
  explicit ScatterStream(std::uint32_t seed = defaultSeed) : state_(seed) {}

  double next() {
    state_ = 1664525U * state_ + 1013904223U;
    // A float can round the final few values to 1 and select past the last tile.
    return state_ * (1.0 / 4294967296.0);
  }

  void shuffle(int* begin, int count) {
    for (int n = count; n > 1; --n) std::swap(begin[n - 1], begin[int(n * next())]);
  }
};

}  // namespace qcut::transitions::camera
