#pragma once

#include "ae-layers.hpp"
#include "rgba-sample.hpp"

namespace qcut::transitions::depth {

namespace projection {
inline float snap(float pos) { return std::nearbyint(pos * 256) / 256; }

// The two halves of the byte range have opposite rounding bias.
inline float biased(float value) { return value + (value < 128 ? 17.f : 15.f) / 32; }

struct Tap {
  int low, high;
  float weight;
};

template <int side>
Tap tap(float pos, int stride) {
  const float x = std::clamp(snap(pos) - .5f, 0.f, float(side - 1));
  const int base = int(x);
  return {base * stride, std::min(base + 1, side - 1) * stride, x - base};
}

template <int side>
Tap scaledTap(std::size_t i, std::size_t count, int stride) {
  return tap<side>((i + .5f) * side / count, stride);
}
}  // namespace projection

template <int side>
void projectSquare(const Sampler& target, Pixels input, Output out) {
  std::vector<projection::Tap> xs;
  xs.reserve(target.width);
  for (std::size_t x = 0; x < target.width; ++x)
    xs.push_back(projection::scaledTap<side>(x, target.width, 4));
  ae::parallelRows<16384>(target, [&](std::size_t begin, std::size_t end) {
    auto offset = begin * target.width * 4;
    for (auto row = begin; row < end; ++row) {
      const auto y = projection::scaledTap<side>(row, target.height, side * 4);
      for (const auto& x : xs) {
        const auto c = rgba::bilinear(input, x.low, x.high, y.low, y.high, x.weight, y.weight);
        for (int k = 0; k < 4; ++k) out[offset + k] = std::uint8_t(projection::biased(c[k]));
        offset += 4;
      }
    }
  });
}

// Final bilinear projection from a fixed-size square. A downstream blur or displacement
// needs the entire input, so only use this on the last pass before resizing.
template <int side, class Pixel>
void projectedPass(const Sampler& target, Output out, Pixel pixel) {
  if (target.width * 2 >= side && target.height * 2 >= side)
    return ae::parallelPass(Sampler(side, side), out, pixel);

  auto taps = [](std::size_t count) {
    std::vector<int> axis;
    if (count * 2 >= side) {
      axis.reserve(side);
      for (int i = 0; i < side; ++i) axis.push_back(i);
    } else {
      // At this scale adjacent filter footprints are disjoint.
      axis.reserve(count * 2);
      for (std::size_t i = 0; i < count; ++i) {
        const auto tap = projection::scaledTap<side>(i, count, 1);
        axis.push_back(tap.low);
        axis.push_back(tap.high);
      }
    }
    return axis;
  };
  const auto xs = taps(target.width), ys = taps(target.height);
  ae::parallelRows<8192>(Sampler(xs.size(), ys.size()), [&](std::size_t begin, std::size_t end) {
    for (auto row = begin; row < end; ++row) {
      const int y = ys[row];
      for (const int x : xs) {
        const auto offset = (std::size_t(y) * side + x) * 4;
        storeColor(out, offset, pixel(x + .5f, y + .5f, offset));
      }
    }
  });
}

}  // namespace qcut::transitions::depth
