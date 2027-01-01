#pragma once

#include "ae-transform.hpp"
#include "ae-layers.hpp"
#include <limits>
#include <vector>

namespace qcut::transitions::ae {

inline float fraction(float x) { return x - std::floor(x); }

inline float jitterFromSeed(float u, float v) {
  const float x = fraction(u);
  const float y = fraction(v);
  // The Metal dot product fuses the Y term. An ULP here can wrap the final fraction.
  const float bias = std::fma(y, x + 22.541f, x * (y + 22.541f));
  return fraction(((x + bias) + (y + bias)) * (y + bias)) - 0.5f;
}

inline float jitter(float u, float v) {
  return jitterFromSeed(13.517f * u, 13.517f * v);
}

inline void accumulate(Color& sum, Color sample) {
  for (unsigned c = 0; c < 4; ++c) sum[c] += sample[c];
}

inline Color zoom(const Sampler& image, Pixels src, UV bottom, float intensity, float centerY) {
  const float dx = (bottom.u - .5f) * intensity, dy = (bottom.v - centerY) * intensity;
  const float distance = std::sqrt(dx * dx + dy * dy);
  const float taps = std::min(128.f, 5 + 160 * (.9f * distance + .1f));
  const float offset = jitter(bottom.u, bottom.v);
  const float sx = dx / taps, sy = dy / taps;
  const float startX = bottom.u + offset * sx, startY = bottom.v + offset * sy;
  const auto sample = [&](float x, float y) {
    return rgba8::sampleXY(image, src, x * image.width, y * image.height);
  };
  Color total = sample(bottom.u, 1 - bottom.v);
  for (int i = 1; i <= taps; ++i) {
    const float x = startX - sx * i, y = 1 - (startY - sy * i);
    accumulate(total, intensity < 0 ? sample(mirror(x), mirror(y)) : sample(x, y));
  }
  for (float& channel : total) channel = rgba8::toByte(channel / (1 + std::floor(taps)));
  return total;
}

inline Color zoom(const Sampler& image, Pixels src, float u, float v, float intensity,
                  float centerY = 0) {
  return zoom(image, src, UV{u, 1 - v}, intensity, centerY);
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
  parallelRows<16384, 4096>(image, [&](std::size_t begin, std::size_t end) {
    // Walk each tap across a cache-sized run. Keep tap order per pixel and
    // split horizontal runs where clamped texels stop advancing together.
    constexpr int span = 64;
    for (int y = int(begin); y < int(end); ++y) {
      for (int x = 0; x < int(image.width); x += span) {
        const int count = std::min(span, int(image.width) - x);
        const auto origin = 4 * (vertical ? std::size_t(x) : y * image.width);
        std::array<Color, span> colors{};
        for (const auto tap : taps) {
          for (int i = 0; i < count;) {
            const int pos = (vertical ? y : x + i) + tap.left;
            const auto a = origin + stride * std::clamp(pos, 0, width - 1);
            const auto b = origin + stride * std::clamp(pos + 1, 0, width - 1);
            int run = count;
            if (!vertical)
              run = pos >= 0 && pos < width - 1 ? std::min(count - i, width - 1 - pos) : 1;
            for (int j = 0; j < run; ++j) {
              for (int k = 0; k < 4; ++k) {
                const int lo = source[a + 4 * j + k], hi = source[b + 4 * j + k];
                colors[i + j][k] += gamma[lo * 256 + (hi - lo) * tap.fraction] * tap.weight;
              }
            }
            i += run;
          }
        }
        for (int i = 0; i < count; ++i) {
          auto& color = colors[i];
          for (auto& v : color) v = 255 * std::pow(v / total, 1 / 2.2f);
          for (int k = 0; k < 3; ++k) color[k] = std::min(color[k], color[3]);
          storeColor(out, (y * image.width + x + i) * 4, color);
        }
      }
    }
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

inline void angular(const Sampler& image, Pixels source, Output out, float amount,
                    float outerRadius = std::numeric_limits<float>::infinity()) {
  const float w = image.width, h = image.height;
  const float density = amount * 7.9f * 1.56f * w / 720;
  const float sweep = amount * 1.7775f * radians;
  // Every pixel on a ring uses the same angles. Limit the shared table to
  // the sample cap, leaving larger rings on the original step denominator.
  struct Basis {
    float c, s;
  };
  const auto rotation = [&](int steps, int i) {
    const float angle = sweep * (0.5f - float(i) / steps);
    return Basis{std::cos(angle), std::sin(angle)};
  };
  constexpr int cap = 1000;
  // The farthest pixel center is within half a normalized frame diagonal.
  const int rings = std::clamp(1 + int(std::ceil(density * std::hypot(.5f, .5f))), 1, cap);
  std::vector<Basis> table;
  table.reserve(rings * (rings + 1) / 2);
  for (int steps = 1; steps <= rings; ++steps) {
    for (int i = 0; i < steps; ++i) table.push_back(rotation(steps, i));
  }
  parallelPass(image, out, [&](float x, float y, std::size_t) {
    const float dx = x - w / 2, dy = y - h / 2;
    if (dx * dx + dy * dy > outerRadius * outerRadius) return Color{};
    const float radius = std::hypot(dx / w, dy / h);
    const int steps = 1 + int(std::ceil(density * radius));
    const int count = std::min(steps, cap);
    Color sum{};
    for (int i = 0; i < count; ++i) {
      const auto [c, s] = steps <= rings ? table[(steps - 1) * steps / 2 + i] : rotation(steps, i);
      const auto tap =
          texture(image, source, {0.5f + (c * dx - s * dy) / w, 0.5f + (s * dx + c * dy) / h});
      accumulate(sum, tap);
    }
    for (float& v : sum) v /= count;
    return sum;
  });
}

}  // namespace qcut::transitions::ae
