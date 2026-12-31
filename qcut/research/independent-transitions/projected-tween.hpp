#pragma once

#include "camera-clock.hpp"
#include "projected-material.hpp"

namespace qcut::transitions::projected {

inline unsigned trackCount(std::string_view id) {
  if (id == "ring-pulse") return 7;
  if (id == "stagger-pan") return 6;
  return 0;
}

// Evaluate once per frame in script precision. Time, displacement, brightness
// and transition progress have independent start times even on the same plane.
inline Stage sampleStage(const Material& material, double progress, const camera::TweenClock& clock) {
  Stage stage = material.sample(progress);
  const double t = std::round(progress * 1e6) * .002;
  constexpr double pi = std::numbers::pi;
  if (material.id == "ring-pulse") {
    // The last callback replaces a square UV domain with the input aspect.
    stage.useAspect = clock.elapsed(t, 0, 2000, 6, 6) >= 0;
    const double p = clock.phase(t, 0, 2000, 3, 0);
    stage.phase = p < .5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
    stage.clock = 2000 * clock.phase(t, 0, 2000, 5, 5);
    if (t <= 860) {
      stage.scale = .08 * std::sin(pi * .5 * clock.phase(t, 50, 800, 2, 1));
    } else {
      const double v = clock.phase(t, 850, 1200, 0, 2);
      stage.scale = .08 * (v == 0 ? 1 : 1 - std::exp2(10 * v - 10));
    }
    if (t <= 610) {
      const double y = 1 - clock.phase(t, 0, 600, 4, 3);
      stage.gain = 1 + .5 * std::sqrt(1 - y * y);
    } else {
      stage.gain = 1 + .5 * std::cos(pi * .5 * clock.phase(t, 600, 1400, 1, 4));
    }
  } else if (material.id == "stagger-pan") {
    const auto envelope = [&](int rank, int index) {
      const bool rising = t <= 910;
      const double u = rising ? clock.phase(t, 300, 600, rank, index)
                              : clock.phase(t, 900, 600, rank - 3, index + 1);
      const double fall = u == 1 ? 0 : std::exp2(-10 * u);
      return rising ? 1 - fall : fall;
    };
    stage.phase = .5 - .5 * std::cos(pi * clock.phase(t, 300, 1200, 2, 0));
    stage.clock = 2 * clock.phase(t, 0, 2000, 5, 5);
    stage.scale = .15 * envelope(3, 1);
    stage.gain = envelope(4, 3);
  }
  return stage;
}

}  // namespace qcut::transitions::projected
