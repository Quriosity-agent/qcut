#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions::ae {

inline void comicDots(const Sampler& image, Pixels src, Output out, std::vector<uint8_t>& work,
                      float frequency, float degrees, float softness, bool inverse, float quality) {
  const Sampler reduced(std::max<size_t>(1, image.width * quality),
                        std::max<size_t>(1, image.height * quality));
  work.resize(4 * reduced.width * reduced.height);
  parallelPass(reduced, work, [&](float x, float y, size_t) {
    return image.sample(src, x / reduced.width, y / reduced.height);
  });
  float a = degrees * 0.01745329252f;
  float c = std::cos(a), s = std::sin(a);
  parallelPass(image, out, [&](float x, float y, size_t) {
    auto t = reduced.sample(work, x / image.width, y / image.height);
    float l = (t[0] * .299f + t[1] * .587f + t[2] * .114f) / std::max(t[3], .255f);
    float u = (x - image.width * .5f) / image.height, v = .5f - y / image.height;
    auto wave = [&](float z) {
      float p = z * frequency;
      return p - std::floor(p) - .5f;
    };
    auto r = std::hypot(wave(c * u - s * v), wave(s * u + c * v));
    auto value = inverse ? l + r - .9f : l - r - .1f;
    float v1 = t[3] * (softness > 0 ? smoothStep(-softness, softness, value) : float(value >= 0));
    return Color{v1, v1, v1, t[3]};
  });
}

}  // namespace qcut::transitions::ae
