#pragma once

#include <algorithm>
#include <array>
#include <charconv>
#include <stdexcept>
#include <string_view>

namespace qcut::transitions::camera {

// Tween registrations advance at least one microsecond even when the
// wall clock has not advanced.
class TweenClock {
  std::array<double, 200> starts_{};

  static unsigned number(std::string_view field) {
    unsigned value = 0;
    if (field.empty() || (field.size() > 1 && field.front() == '0'))
      throw std::invalid_argument("Invalid tween clock number");
    const auto end = field.data() + field.size();
    const auto [ptr, ec] = std::from_chars(field.data(), end, value);
    if (ec != std::errc{} || ptr != end)
      throw std::invalid_argument("Invalid tween clock number");
    return value;
  }

 public:
  TweenClock() {
    for (std::size_t i = 0; i < starts_.size(); ++i) starts_[i] = (i + 1) * .001;
  }

  // Registration index (zero based) and elapsed whole milliseconds, e.g. 20:1,150:2.
  static TweenClock parse(std::string_view text, std::size_t tracks = 200) {
    TweenClock clock;
    unsigned next = 0, previousMs = 0;
    for (;;) {
      const auto comma = text.find(',');
      const auto pair = text.substr(0, comma);
      const auto colon = pair.find(':');
      if (colon == pair.npos) throw std::invalid_argument("Expected index:milliseconds");
      const unsigned index = number(pair.substr(0, colon));
      const unsigned ms = number(pair.substr(colon + 1));
      if (index < next || index >= std::min(tracks, clock.starts_.size()) || ms <= previousMs || ms > 60000)
        throw std::invalid_argument("Tween clock jumps must increase and stay in range");
      clock.starts_[index] = ms;
      next = index + 1;
      previousMs = ms;
      if (comma == text.npos) break;
      text.remove_prefix(comma + 1);
    }
    for (std::size_t i = 1; i < clock.starts_.size(); ++i) {
      if (clock.starts_[i] < 1) clock.starts_[i] = clock.starts_[i - 1] + .001;
    }
    return clock;
  }

  // Pending tweens are sampled in descending delay order. Completed tracks
  // receive an extra 2 ms on their first final update before restarting.
  double elapsed(double ms, double delay, double duration, int rank, std::size_t index) const {
    const double sample = ms <= delay + 10 ? 2 + .04 * rank
                         : ms >= delay + duration ? duration + 2 : ms - delay;
    return sample - startMs(index);
  }

  double phase(double ms, double delay, double duration, int rank, std::size_t index) const {
    return std::clamp(elapsed(ms, delay, duration, rank, index) / duration, 0., 1.);
  }

  double startMs(std::size_t index) const { return starts_.at(index); }
};

using TunnelClock = TweenClock;

}  // namespace qcut::transitions::camera
