#pragma once

#include <algorithm>
#include <bit>
#include <charconv>
#include <cstdint>
#include <memory>
#include <stdexcept>
#include <string_view>
#include <vector>

namespace qcut::transitions::camera {

// Each scene takes a fresh cursor. Copies share only the immutable draws so
// fallback, out-of-order seeks and another cut cannot advance each other.
class ScatterStream {
  std::uint32_t state_;
  std::shared_ptr<const std::vector<double>> draws_;
  std::size_t position_ = 0;

  static double unit(std::uint32_t state) {
    // A float can round the last few values to 1 and index past the last tile.
    return state * (1.0 / 4294967296.0);
  }

 public:
  static constexpr std::uint32_t defaultSeed = 27;
  ScatterStream(std::uint32_t seed = defaultSeed) : state_(seed) {}

  // Hex binary64 preserves both comparison order and subpixel rotations.
  static ScatterStream replay(std::string_view hex) {
    constexpr std::size_t word = 16;
    if (hex.empty() || hex.size() % word || hex.size() / word > 2400)
      throw std::invalid_argument("Invalid camera layout draw count");
    auto draws = std::make_shared<std::vector<double>>();
    draws->reserve(hex.size() / word);
    while (!hex.empty()) {
      std::uint64_t bits = 0;
      const auto end = hex.data() + word;
      const auto r = std::from_chars(hex.data(), end, bits, 16);
      const double value = std::bit_cast<double>(bits);
      if (r.ec != std::errc{} || r.ptr != end || !(value >= 0 && value < 1))
        throw std::invalid_argument("Invalid camera layout draw");
      draws->push_back(value);
      hex.remove_prefix(word);
    }
    ScatterStream result;
    result.draws_ = std::move(draws);
    return result;
  }

  std::size_t count() const { return draws_ ? draws_->size() : 0; }

  void requireRemaining(std::size_t n) const {
    if (draws_ && count() - position_ != n)
      throw std::invalid_argument("Wrong number of camera layout draws");
  }

  // Jump directly to a seek's grain phase by squaring the affine LCG step.
  double at(std::size_t index) const {
    if (draws_) return draws_->at(position_ + index);
    std::uint32_t a = 1664525U, b = 1013904223U, state = state_;
    for (; index; index >>= 1) {
      if (index & 1) state = a * state + b;
      b *= a + 1;
      a *= a;
    }
    return unit(1664525U * state + 1013904223U);
  }

  double next() {
    if (draws_) {
      if (position_ >= count()) throw std::invalid_argument("Missing camera layout draw");
      return (*draws_)[position_++];
    }
    state_ = 1664525U * state_ + 1013904223U;
    return unit(state_);
  }

  void shuffle(int* begin, int count) {
    for (int n = count; n > 1; --n) std::swap(begin[n - 1], begin[int(n * next())]);
  }
};

}  // namespace qcut::transitions::camera
