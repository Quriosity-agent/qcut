#pragma once

#include <cmath>
#include <numbers>
#include <span>

namespace qcut::transitions {

#ifdef QCUT_METAL_SINE
bool metalSine(std::span<float> values);
#endif

inline void noiseSine(std::span<float> values) {
#ifdef QCUT_METAL_SINE
  if (metalSine(values)) return;
#endif
  // Approximate the measured GPU sine using a folded half turn and a
  // 24-bit phase grid. The bias was fitted to a sweep of float inputs.
  constexpr double pi = std::numbers::pi;
  constexpr double grid = 1 << 24;
  for (float& x : values) {
    const double turn = std::remainder(double(x), 2 * pi);
    const float phase = std::copysign(std::remainder(turn, pi) / pi, turn);
    const double cell = std::floor(std::abs(double(phase)) * grid) / grid;
    const float weight = (cell > 0 ? std::sin(pi * cell) / cell : pi) - 35e-9;
    x = phase * weight;
  }
}

}  // namespace qcut::transitions
