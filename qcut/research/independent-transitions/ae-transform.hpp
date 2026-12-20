#pragma once

#include "sampling.hpp"

namespace qcut::transitions::ae {

inline constexpr float radians = 0.01745329252f;

struct UV {
  float u, v;

  bool inside() const { return u >= 0 && u <= 1 && v >= 0 && v <= 1; }
};

struct Placement {
  float x, y, scale;

  UV inverse(float u, float v) const {
    return {0.5f + (u - x) / scale, 0.5f + (v - y) / scale};
  }
};

class Rotation {
  float cosine_, sine_;

 public:
  explicit Rotation(float degrees)
      : cosine_(std::cos(degrees * radians)), sine_(std::sin(degrees * radians)) {}

  UV inverse(const Sampler& image, float x, float y) const {
    const float w = image.width, h = image.height;
    const float dx = x - w / 2, dy = y - h / 2;
    return {0.5f + (dx * cosine_ + dy * sine_) / w, 0.5f + (dy * cosine_ - dx * sine_) / h};
  }
};

inline float mirror(float u) {
  const float phase = std::fmod(std::abs(u), 2.f);
  return std::min(phase, 2 - phase);
}

// Round to the texture unit's eight fractional bits before interpolation.
inline Color texture(const Sampler& image, Pixels src, UV uv) {
  const auto align = [](float coord, float extent) {
    return std::nearbyint(coord * extent * 256) / (extent * 256);
  };
  return image.sample(src, align(uv.u, image.width), align(uv.v, image.height));
}

}  // namespace qcut::transitions::ae
