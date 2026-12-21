#pragma once

#include <cmath>
#include <cstddef>
#include <numbers>
#include <span>

namespace qcut::transitions {

#ifdef QCUT_METAL_SINE
bool metalSine(std::span<float> values);
bool metalTextureRows(std::span<float> values, std::size_t width);
#endif

inline void textureRows(std::span<float> rows, [[maybe_unused]] std::size_t width) {
#ifdef QCUT_METAL_SINE
  if (metalTextureRows(rows, width)) return;
#endif
  for (std::size_t y = 0; y < rows.size(); ++y) rows[y] = (y + .5f) / rows.size();
}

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
