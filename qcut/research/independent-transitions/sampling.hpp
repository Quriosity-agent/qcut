#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <span>
#include <stdexcept>
#include <string_view>

namespace qcut::transitions {

using Pixels = std::span<const std::uint8_t>;
using Output = std::span<std::uint8_t>;
using Color = std::array<float, 4>;

// The reference timeline seeks on a one-second clock with microsecond ticks.
inline float timeProgress(double progress) {
  return static_cast<float>(std::round(progress * 1'000'000) / 1'000'000);
}

inline float smoothStep(float low, float high, float value) {
  if (low == high) return value < low ? 0.f : 1.f;
  const float t = std::clamp((value - low) / (high - low), 0.f, 1.f);
  return t * t * (3.f - 2.f * t);
}

inline Color readColor(Pixels pixels, std::size_t offset) {
  return {float(pixels[offset]), float(pixels[offset + 1]),
          float(pixels[offset + 2]), float(pixels[offset + 3])};
}

inline Color mixColor(Color a, Color b, float t) {
  for (unsigned i = 0; i < 4; ++i) a[i] += (b[i] - a[i]) * t;
  return a;
}

inline void storeColor(Output output, std::size_t offset, Color color) {
  for (unsigned i = 0; i < 4; ++i) {
    const float value = std::min(255.f, std::max(0.f, color[i]));
    output[offset + i] = static_cast<std::uint8_t>(std::nearbyint(value));
  }
}

struct Sampler {
  const std::size_t width;
  const std::size_t height;

  Sampler(std::size_t w, std::size_t h) : width(w), height(h) {
    if (!w || !h || w > 16384 || h > 16384) {
      throw std::invalid_argument("Invalid frame size");
    }
  }

  void validate(Pixels a, Pixels b, Output out, double progress) const {
    const auto bytes = width * height * 4;
    if (a.size() != bytes || b.size() != bytes || out.size() != bytes ||
        !std::isfinite(progress) || progress < 0 || progress > 1) {
      throw std::invalid_argument("Invalid RGBA frame or progress");
    }
  }

  // UVs start at the top left. Clamp both taps to the selected image.
  Color sample(Pixels image, float u, float v) const {
    return sampleXY(image, u * width, v * height);
  }

  Color sampleXY(Pixels image, float u, float v) const {
    const float x = std::min(float(width - 1), std::max(0.f, u - 0.5f));
    const float y = std::min(float(height - 1), std::max(0.f, v - 0.5f));
    const auto col = static_cast<std::size_t>(x);
    const auto row = static_cast<std::size_t>(y);
    const auto right = std::min(col + 1, width - 1);
    auto scan = [&](std::size_t r) {
      return mixColor(readColor(image, (r * width + col) * 4),
                      readColor(image, (r * width + right) * 4), x - col);
    };
    return mixColor(scan(row), scan(std::min(row + 1, height - 1)), y - row);
  }
};

}  // namespace qcut::transitions
