#pragma once

#include "ae-layers.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::ae {

#ifdef QCUT_METAL_AE_WINDOW
bool projectedDotRadius(const Sampler&, float frequency, float angle, bool invert,
                        std::span<float>);
bool projectedDots(const Sampler&, Pixels, Output, const Sampler& reduced,
                   float frequency, float angle, float softness, bool inverse);
#endif

inline Sampler dotReduction(const Sampler& image, float quality) {
  return Sampler(std::max<size_t>(1, image.width * quality),
                 std::max<size_t>(1, image.height * quality));
}

inline void reduceForDots(const Sampler& image, Pixels src, const Sampler& reduced,
                          std::vector<std::uint8_t>& work, bool centerRounding) {
  work.resize(4 * reduced.width * reduced.height);
  parallelPass(reduced, work, [&](float x, float y, size_t) {
    if (!centerRounding) {
      auto pixel = rgba8::sampleXY(image, src, x * image.width / reduced.width,
                                    y * image.height / reduced.height);
      for (auto& value : pixel) value = rgba8::toByte(value);
      return pixel;
    }
    auto sample = image.sampleXY(src, x * image.width / reduced.width, y * image.height / reduced.height);
    // This render target quantizes half-integer UNORM ties towards mid-grey.
    for (float& v : sample) v = std::floor(v + (v < 128 ? 17.f : 15.f) / 32);
    return sample;
  });
}

inline float dotLuma(const Color& t) {
  const float alpha = std::max(t[3], .255f);
  return (t[0] / alpha) * .299f + (t[1] / alpha) * .587f + (t[2] / alpha) * .114f;
}

struct DotScreen {
  float frequency, c, s;

  DotScreen(float frequency, float degrees)
      : frequency(frequency), c(std::cos(degrees * .01745329252f)), s(std::sin(degrees * .01745329252f)) {}

  float radius(const Sampler& image, float x, float y) const {
    float u = (x - image.width * .5f) / image.height, v = .5f - y / image.height;
    auto wave = [&](float z) {
      float p = z * frequency;
      return p - std::floor(p) - .5f;
    };
    return std::hypot(wave(c * u - s * v), wave(s * u + c * v));
  }
};

inline void comicDots(const Sampler& image, Pixels src, Output out, std::vector<uint8_t>& work,
                      float frequency, float degrees, float softness, bool inverse, float quality,
                      bool centerRounding = false) {
  const auto reduced = dotReduction(image, quality);
#ifdef QCUT_METAL_AE_WINDOW
  // The projected grid adds one tile before scaling, equivalent only at integral frequencies.
  if (!centerRounding && frequency == std::floor(frequency) &&
      projectedDots(image, src, out, reduced, frequency, degrees, softness, inverse)) return;
#endif
  reduceForDots(image, src, reduced, work, centerRounding);
  const DotScreen dots(frequency, degrees);
  parallelPass(image, out, [&](float x, float y, size_t) {
    // The dot screen samples a quantized intermediate before the ink threshold.
    const auto t = centerRounding
        ? reduced.sample(work, x / image.width, y / image.height)
        : rgba8::sampleBytesXY(reduced, work, x * reduced.width / image.width,
                               y * reduced.height / image.height);
    const float l = dotLuma(t);
    const float r = dots.radius(image, x, y);
    auto value = inverse ? l + r - .9f : l - r - .1f;
    float v1 = t[3] * (softness > 0 ? smoothStep(-softness, softness, value) : float(value >= 0));
    return Color{v1, v1, v1, t[3]};
  });
}

}  // namespace qcut::transitions::ae
