#pragma once

#include "sampling.hpp"
#include <random>

namespace qcut::transitions {

// Each cut owns its own sequence. Preview and export must advance it once
// per interior sample, even if the images happen to contain identical pixels.
class Strobe {
  Sampler frame_;
  std::minstd_rand0 intervals_;
  double previous_ = 0;
  double remaining_ = 0;
  bool incoming_ = false;

 public:
  static bool supports(std::string_view id) { return id == "strobe"; }

  Strobe(std::size_t width, std::size_t height, std::string_view id)
      : frame_(width, height) {
    if (!supports(id)) throw std::invalid_argument("Unknown strobe preset");
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    frame_.validate(a, b, out, progress);
    if (progress > 0 && progress < 1) {
      const double tick = std::round(progress * 1'000'000) / 1'000'000;
      remaining_ -= std::abs(tick - previous_);
      previous_ = tick;
      if (remaining_ < 0) {
        incoming_ = !incoming_;
        // The reference samples inclusive 10–170 ms holds on a normalized
        // one-second timeline. Overshoot is discarded at every switch.
        const auto ms = 10 + (std::uint64_t{intervals_()} * 161 >> 31);
        remaining_ = ms * 0.001;
      }
    }
    const auto src = progress == 1 || (progress != 0 && incoming_) ? b : a;
    std::copy(src.begin(), src.end(), out.begin());
  }
};

}  // namespace qcut::transitions
