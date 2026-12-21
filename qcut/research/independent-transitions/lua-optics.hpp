#pragma once

#include "ae-turbulence.hpp"

namespace qcut::transitions {

class LuaOptics {
  using Pair = ae::Turbulence::Pair;

 public:
  static Pair gradient(float x, float y, float seed, float time) {
    const auto frac = ae::Turbulence::fraction;
    const auto hash = [&](float scale, float bias) {
      const float a = frac(x * scale), b = frac(y * scale);
      const float v = std::fma(b, a + bias, a * (b + bias));
      return Pair{a + v, b + v};
    };
    const auto base = hash(1324.518f, 22.541f);
    const float phase = frac((base[0] + base[1]) * base[1]);
    const float tick = time + phase;
    // The shader rounds the channel salt before adding it to the tick.
    // Fusing this multiply-add reseeds whole cells on optimized builds.
    const volatile float salt = seed * .8031f;
    const auto point = [&](float index) {
      const auto p = hash(std::fma(index, 4.412f, 34.532f) + salt, 15.434f);
      const float a = p[0] + (p[1] + .523f);
      return Pair{frac(std::fma(a, p[1], phase)), frac(std::fma(a, p[0], phase))};
    };
    const auto a = point(std::floor(tick)), b = point(std::floor(tick) + 1);
    return {2 * std::lerp(a[0], b[0], frac(tick)) - 1, 2 * std::lerp(a[1], b[1], frac(tick)) - 1};
  }

 public:
  // Older Lua materials use quintic lattice interpolation, with independent
  // vector seeds instead of the evolving angle of composition turbulence.
  static ae::Turbulence::Octave channel(const Sampler& image, float time, float pitch = 1,
                                        Pair seeds = {1, 3}) {
    ae::Turbulence::Octave grid(image, pitch, time, 0, 1);
    for (auto* axis : {&grid.x, &grid.y}) {
      for (auto& cell : axis->cells) {
        const float t = cell.fraction;
        cell.blend = t * t * t * (10 + t * (6 * t - 15));
      }
    }
    auto target = grid.field.begin();
    for (int y : grid.y.coordinates)
      for (int x : grid.x.coordinates)
        *target++ = {gradient(x, y, seeds[0], time), gradient(x, y, seeds[1], time)};
    return grid;
  }

  static void defocus(const Sampler& image, Pixels src, Output dst, int taps, bool vertical,
                      bool capToAlpha = false) {
    if (taps < 1 || taps > 20) throw std::invalid_argument("Invalid Lua blur radius");
    const float step = std::min(image.width, image.height) / 720.f;
    const float sigma = taps * (4.f / 15);
    float total = 1;
    std::array<float, 21> weights{};
    for (int i = 1; i <= taps; ++i) {
      weights[i] = std::exp(-.5f * i * i / (sigma * sigma));
      total += 2 * weights[i];
    }
    static const auto gamma = [] {
      std::array<float, 4081> lut{};
      for (std::size_t i = 0; i < lut.size(); ++i) lut[i] = std::pow(i / 4080.f, 2.2f);
      return lut;
    }();
    // Each separable pass samples exactly on one axis. Precompute its two
    // clamped texel addresses per tap, retaining the per-sample gamma lookup.
    struct Tap {
      int lo, hi;
      float mix, weight;
    };
    const int length = vertical ? image.height : image.width;
    const int stride = vertical ? image.width * 4 : 4;
    std::vector<Tap> lookup;
    lookup.reserve(length * 2 * taps);
    for (int k = 0; k < length; ++k) {
      for (int i = 1; i <= taps; ++i) {
        for (int sign : {-1, 1}) {
          const float distance = step * sign * i;
          const float u = std::clamp((k + .5f + distance) - .5f, 0.f, float(length - 1));
          const int first = int(u);
          lookup.push_back(
              {first * stride, std::min(first + 1, length - 1) * stride, u - first, weights[i]});
        }
      }
    }
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t index) {
      const int center = int(vertical ? y : x);
      const auto* row = src.data() + (index - center * stride);
      Color result = readColor(src, index);
      for (auto& v : result) v = gamma[int(v * 16)];
      const auto* kernel = lookup.data() + center * 2 * taps;
      for (int i = 0; i < taps * 2; ++i) {
        const auto& tap = kernel[i];
        for (int c = 0; c < 4; ++c) {
          const float lo = row[tap.lo + c], hi = row[tap.hi + c];
          const float value = lo + tap.mix * (hi - lo);
          result[c] += gamma[int(value * 16 + .5f)] * tap.weight;
        }
      }
      for (auto& v : result) v = 255 * std::pow(v / total, 1 / 2.2f);
      if (capToAlpha)
        for (int k = 0; k < 3; ++k) result[k] = std::min(result[k], result[3]);
      return result;
    });
  }
};

}  // namespace qcut::transitions
