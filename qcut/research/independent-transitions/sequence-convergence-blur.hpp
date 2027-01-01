#pragma once

#include "sequence-convergence-motion.hpp"
#include "sequence-light-blur.hpp"

namespace qcut::transitions {

struct ConvergenceBlur {
#ifdef QCUT_METAL_CONVERGENCE
  static bool metalMasks(const Sampler& image, const Sampler& small, Pixels source,
                         std::array<float, 4> cutoffs, Output key, Output bands, Output shadow);
  static bool metalBand(const Sampler& image, const Sampler& small, Pixels source, Pixels mask,
                        const Sampler& target, Output dest, int layer, int taps);
  static bool metalHalo(const Sampler& image, const Sampler& small, Output field,
                        bool initialHighlight, float intensity);
#endif

  // Both layers share a target sized by the incoming clock. Only the tap counts differ.
  static float incomingRadius(double t) {
    return 27.5f * ConvergenceMotion::ramp(t, 39, 58, ConvergenceMotion::smooth, 1, 0);
  }

  static Sampler reduced(const Sampler& image, double t) {
    const float scale = 1 - incomingRadius(t) / 50;
    const auto extent = [scale](std::size_t v) {
      return std::max<std::size_t>(1, std::size_t(v * scale));
    };
    return Sampler(extent(image.width), extent(image.height));
  }

  // Shader offsets use full-frame dimensions even when rounding changes the target aspect.
  static float spacing(const Sampler& image, const Sampler& target, bool vertical) {
    const auto ratio =
        vertical ? float(target.height) / image.height : float(target.width) / image.width;
    return ratio * std::min(image.width, image.height) / std::min(target.width, target.height);
  }

  static int taps(bool incoming, double t) {
    if (incoming) return int(incomingRadius(t));
    return int(27.5f * ConvergenceMotion::ramp(t * (58. / 60), 0, 19, ConvergenceMotion::smooth));
  }

  struct Kernel {
    int taps;
    float step;
  };
  static constexpr int levels = 8;
  static constexpr int maxTaps = 255;
  static constexpr float glowX = .9912279f, glowY = .1321637f;
  static constexpr float savedExposure = .40209594f;

  static Kernel haloKernel(int level, bool initialHighlight) {
    // The first outgoing highlight uses saved material values before the script updates.
    if (initialHighlight) {
      constexpr Kernel saved[levels] = {{16, 1}, {255, 1}, {0, 1},  {0, 1},
                                        {0, 1},  {4, 16},  {4, 32}, {4, 64}};
      return saved[level];
    }
    const float support = std::ldexp(100.f, level + 1 - levels);
    return {std::min(int(support), 4), std::max(1.f, support / 4)};
  }

  static float linearGlow(float channel) { return sequence::linearGlow(channel); }
  static float encodedGlow(float linear) { return sequence::encodedGlow(linear); }

 private:
  struct Axis {
    int first, last;
    float fraction;

    Axis(float center, int extent) {
      const float x =
          std::clamp(std::floor(center * 256 + .5f) / 256 - .5f, 0.f, float(extent - 1));
      first = int(x);
      last = std::min(first + 1, extent - 1);
      fraction = x - first;
    }
  };

 public:
  // The first blur reads the full-resolution matte. Resizing first erases thin highlights.
  template <bool Glow = false>
  static void horizontal(const Sampler& image, Pixels src, const Sampler& plane, Output dst,
                         int radius) {
    const float step = std::min(image.width, image.height) / 720.f * (Glow ? glowX : 1.f);
    const int count = 2 * radius + 1;
    std::vector<float> weights(count);
    float norm = 0;
    for (int j = 0; j < count; ++j) {
      const float d = radius ? (Glow ? 4.f : 3.75f) * (j - radius) / radius : 0;
      weights[j] = std::exp(-.5f * d * d);
      norm += weights[j];
    }

    // Every scanline samples the same columns. Snap each complete tap position once.
    std::vector<Axis> columns;
    columns.reserve(count * plane.width);
    for (std::size_t x = 0; x < plane.width; ++x) {
      const float center = (x + .5f) / plane.width * image.width;
      for (int j = -radius; j <= radius; ++j) columns.emplace_back(center + j * step, image.width);
    }
    sequenceLightPass<2048>(plane, dst, [&](float x, float y, std::size_t) {
      const Axis row(y / plane.height * image.height, image.height);
      const auto* top = src.data() + row.first * image.width * 4;
      const auto* bottom = src.data() + row.last * image.width * 4;
      const auto* taps = columns.data() + int(x) * count;
      const int first = taps[0].first, last = taps[count - 1].last;
      if (sequenceUniformSpan<4>(top, first, last, 4) &&
          (!row.fraction ||
           std::memcmp(top + 4 * first, bottom + 4 * first, 4 * (last - first + 1)) == 0))
        return readColor(src, (row.first * image.width + first) * 4);

      Color sum{};
      for (int j = 0; j < count; ++j) {
        const auto tap = taps[j];
        auto scan = [&](const std::uint8_t* p) {
          const int a = p[tap.first * 4], b = p[tap.last * 4];
          return a + (b - a) * tap.fraction;
        };
        for (int c = 0; c < 4; ++c) {
          const float a = scan(top + c), b = scan(bottom + c);
          const float s = a + (b - a) * row.fraction;
          sum[c] += weights[j] * (Glow ? linearGlow(s) : sequenceLinearLight(s));
        }
      }
      for (auto& value : sum) value = 255 * std::pow(value / norm, 1 / (Glow ? 2.4f : 2.2f));
      return sum;
    });
  }
};
}  // namespace qcut::transitions
