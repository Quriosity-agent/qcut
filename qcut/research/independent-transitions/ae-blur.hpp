#pragma once

#include "ae-transform.hpp"
#include "ae-layers.hpp"
#include <vector>

namespace qcut::transitions::ae {

inline float fraction(float x) { return x - std::floor(x); }

inline float jitter(float u, float v) {
  const float x = fraction(13.517f * u);
  const float y = fraction(13.517f * v);
  const float bias = x * (y + 22.541f) + y * (x + 22.541f);
  return fraction(((x + bias) + (y + bias)) * (y + bias)) - 0.5f;
}

inline void accumulate(Color& sum, Color sample) {
  for (unsigned c = 0; c < 4; ++c) sum[c] += sample[c];
}

inline Color zoom(const Sampler& image, Pixels a, float u, float v, float intensity,
                  float centerY = 0) {
  // Center Y is measured from the bottom of a top-down frame.
  const float dx = (u - 0.5f) * intensity, dy = (1 - v - centerY) * intensity;
  const float distance = std::sqrt(dx * dx + dy * dy);
  const float taps = std::min(128.f, 5 + 160 * (0.1f + 0.9f * distance));
  const float offset = jitter(u, 1 - v);
  Color total = image.sample(a, u, v);
  for (int i = 1; i <= taps; ++i) {
    const float step = (i - offset) / taps;
    const float x = u - dx * step, y = v + dy * step;
    accumulate(total, intensity < 0 ? image.sample(a, mirror(x), mirror(y)) : image.sample(a, x, y));
  }
  for (float& channel : total) channel /= 1 + std::floor(taps);
  return total;
}

inline void gammaBlurAxis(const Sampler& image, Pixels source, Output out, int radius,
                          bool expanded, bool vertical) {
  const int width = static_cast<int>(vertical ? image.height : image.width);
  const auto stride = vertical ? image.width * 4 : 4;
  const float spacing = std::min(image.width, image.height) / (expanded ? 1008.f : 720.f);
  struct Tap {
    int left, fraction;
    float weight;
  };
  std::vector<Tap> taps;
  float total = 0;
  for (int i = -radius; i <= radius; ++i) {
    const float x = i * spacing;
    const int left = int(std::floor(x));
    const float t = i * 3.75f / std::max(radius, 1);
    const float weight = std::exp(-0.5f * t * t);
    taps.push_back({left, int(std::nearbyint((x - left) * 256)), weight});
    total += weight;
  }
  // Decode after bilinear sampling. The texture unit uses 8 fractional bits.
  static const auto gamma = [] {
    std::vector<float> lut(255 * 256 + 1);
    for (std::size_t i = 0; i < lut.size(); ++i) lut[i] = std::pow(i / 65280.f, 2.2f);
    return lut;
  }();
  parallelPass(image, out, [&](float u, float v, std::size_t index) {
    const int x = int(vertical ? v : u);
    const auto row = index - stride * x;
    Color sum{};
    for (const auto tap : taps) {
      const auto left = row + stride * std::clamp(x + tap.left, 0, width - 1);
      const auto right = row + stride * std::clamp(x + tap.left + 1, 0, width - 1);
      for (unsigned c = 0; c < 4; ++c) {
        const int lo = source[left + c], hi = source[right + c];
        sum[c] += gamma[lo * 256 + (hi - lo) * tap.fraction] * tap.weight;
      }
    }
    for (auto& v : sum) v = 255 * std::pow(v / total, 1 / 2.2f);
    for (unsigned c = 0; c < 3; ++c) sum[c] = std::min(sum[c], sum[3]);
    return sum;
  });
}

#ifdef QCUT_METAL_AE_MOTION
bool metalGammaBlur(const Sampler& image, Pixels source, Output out, int radius);
#endif

inline void gammaBlur(const Sampler& image, Pixels source, Output out, int radius,
                      std::vector<std::uint8_t>& scratch) {
#ifdef QCUT_METAL_AE_MOTION
  if (metalGammaBlur(image, source, out, radius)) return;
#endif
  scratch.resize(out.size());
  gammaBlurAxis(image, source, scratch, radius, false, false);
  gammaBlurAxis(image, scratch, out, radius, false, true);
}

inline void horizontal(const Sampler& image, Pixels source, Output out, int radius,
                       bool expanded = true) {
  gammaBlurAxis(image, source, out, radius, expanded, false);
}

inline void angular(const Sampler& image, Pixels source, Output out, float amount) {
  const float w = image.width, h = image.height;
  const float density = amount * 7.9f * 1.56f * w / 720;
  const float sweep = amount * 1.7775f * radians;
  for (std::size_t y = 0; y < image.height; ++y) {
    for (std::size_t x = 0; x < image.width; ++x) {
      const float dx = x + 0.5f - w / 2, dy = y + 0.5f - h / 2;
      const float radius = std::hypot(dx / w, dy / h);
      const int steps = 1 + int(std::ceil(density * radius));
      const int count = std::min(steps, 1000);
      Color sum{};
      for (int i = 0; i < count; ++i) {
        const float angle = sweep * (0.5f - float(i) / steps);
        const float c = std::cos(angle), s = std::sin(angle);
        const auto tap = texture(image, source, {0.5f + (c * dx - s * dy) / w,
                                 0.5f + (s * dx + c * dy) / h});
        for (unsigned k = 0; k < 4; ++k) sum[k] += tap[k];
      }
      for (float& v : sum) v /= count;
      storeColor(out, 4 * (y * image.width + x), sum);
    }
  }
}

}  // namespace qcut::transitions::ae
