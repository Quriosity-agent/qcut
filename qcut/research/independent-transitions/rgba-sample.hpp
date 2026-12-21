#pragma once

#include "sampling.hpp"

namespace qcut::transitions::rgba {

#if defined(__clang__)
using Sample = float __attribute__((ext_vector_type(4)));

inline Sample load(Pixels src, int offset) {
  using Bytes = unsigned char __attribute__((ext_vector_type(4)));
  Bytes values;
  __builtin_memcpy(&values, src.data() + offset, sizeof(values));
  return __builtin_convertvector(values, Sample);
}

inline Sample lerp(Sample a, Sample b, float t) { return a + (b - a) * t; }
inline void add(Sample& sum, Sample color, float gain = 1) { sum += color * gain; }
#else
using Sample = Color;

inline Sample load(Pixels src, int offset) { return readColor(src, offset); }
inline Sample lerp(Sample a, Sample b, float t) { return mixColor(a, b, t); }
inline void add(Sample& sum, Sample color, float gain = 1) {
  for (int c = 0; c < 4; ++c) sum[c] += color[c] * gain;
}
#endif

// Address components are byte offsets. Keep the two horizontal interpolations
// before the vertical one so fixed-point texture weights round identically.
inline Sample bilinear(Pixels src, int x0, int x1, int y0, int y1, float fx, float fy) {
  const auto a = lerp(load(src, y0 + x0), load(src, y0 + x1), fx);
  const auto b = lerp(load(src, y1 + x0), load(src, y1 + x1), fx);
  return lerp(a, b, fy);
}

inline Sample sampleXY(Pixels src, int width, int height, float u, float v) {
  const float x = std::clamp(u - .5f, 0.f, float(width - 1));
  const float y = std::clamp(v - .5f, 0.f, float(height - 1));
  const int col = int(x), row = int(y), stride = width * 4;
  return bilinear(src, col * 4, std::min(col + 1, width - 1) * 4,
                  row * stride, std::min(row + 1, height - 1) * stride, x - col, y - row);
}

}  // namespace qcut::transitions::rgba
