#pragma once

#include "ae-gaussian.hpp"
#ifdef QCUT_METAL_DIRECTIONAL
#include "ae-directional.hpp"
#endif

namespace qcut::transitions::ae {

// The texture that the taps read: the frame at the blur's own size, stored as RGBA8.
inline void streakSource(const Sampler& full, Pixels src, const Sampler& size, Output dst) {
  parallelPass(size, dst, [&](float x, float y, std::size_t) {
    return samplePlate(full, src, {x / size.width, y / size.height});
  });
}

// A directional blur in one draw: every target pixel taps the reduced texture itself and
// only the normalized sum is stored. Convolving at the reduced size and enlarging that
// would round to RGBA8 once too often. Taps outside the texture are dropped.
inline void streakFilter(const Sampler& full, const Sampler& from, Pixels src, const Sampler& to,
                         Output dst, float amount, bool vertical, bool glow = false) {
  const auto along = [&](const Sampler& size) { return vertical ? size.height : size.width; };
  const auto across = [&](const Sampler& size) { return vertical ? size.width : size.height; };
  const float extent = along(from), scale = GaussianBlur::radiusFor(full, 1000) / along(full);
  const float falloff = glow ? 3.125f : 4.5f * scale * scale;
  const float count = GaussianBlur::directionalSamples(amount);
  const float radius = scale * amount / 1000 * extent;
  struct Pair { float move, weight; };
  std::vector<Pair> pairs;
  for (int i = 1; i <= count; ++i) {
    const float t = i / count;
    pairs.push_back({t * radius, std::exp(-falloff * t * t)});
  }

  // The texture unit snaps to 1/256 texel; the clamp repeats the edge texels.
  const auto address = [](float at, std::size_t size) {
    return std::clamp(int(std::nearbyint(at * 256)) - 128, 0, int(size - 1) * 256);
  };
  // All lines along the blur share these taps, in the order in which they are summed.
  struct Tap { int at; float weight; };
  struct Pixel { std::size_t end; float total; };
  std::vector<Tap> taps;
  taps.reserve(along(to) * (2 * pairs.size() + 1));
  std::vector<Pixel> pixels(along(to));
  for (std::size_t i = 0; i < pixels.size(); ++i) {
    const float center = (i + .5f) / along(to) * extent;
    float total = 0;
    const auto add = [&](float at, float weight) {
      if (at < 0 || at > extent) return;
      taps.push_back({address(at, along(from)), weight});
      total += weight;
    };
    add(center, 1);
    for (const auto [move, weight] : pairs) {
      add(center - move, weight);
      add(center + move, weight);
    }
    pixels[i] = {taps.size(), total};
  }

  // A strip of lines is filtered at once, so that the lanes vectorize for both axes.
  constexpr std::size_t strip = 16, lanes = 4 * strip;
  const std::size_t srcNext = vertical ? 4 * from.width : 4, srcLine = vertical ? 4 : 4 * from.width;
  const std::size_t dstNext = vertical ? 4 * to.width : 4, dstLine = vertical ? 4 : 4 * to.width;
  parallelRows<1>(Sampler(1, (across(to) + strip - 1) / strip), [&](std::size_t begin, std::size_t end) {
    std::vector<float> texels((along(from) + 1) * lanes);  // A spare texel follows the last one.
    for (std::size_t first = begin * strip; first < std::min(end * strip, across(to)); first += strip) {
      const std::size_t used = std::min(strip, across(to) - first);
      // Interpolate across the blur once per line, exactly, in units of 1/16 byte.
      for (std::size_t j = 0; j < used; ++j) {
        const int at = address((first + j + .5f) / across(to) * across(from), across(from)), t = at & 255;
        const auto* near = src.data() + (at >> 8) * srcLine;
        const auto* far = t ? near + srcLine : near;
        for (std::size_t i = 0; i < along(from); ++i)
          for (std::size_t c = 0; c < 4; ++c)
            texels[i * lanes + 4 * j + c] = (near[i * srcNext + c] * (256 - t) + far[i * srcNext + c] * t) / 16.f;
      }
      const Tap* tap = taps.data();
      for (std::size_t i = 0; i < pixels.size(); ++i) {
        float sum[lanes]{};
        for (const Tap* last = taps.data() + pixels[i].end; tap != last; ++tap) {
          const float* near = &texels[(tap->at >> 8) * lanes];
          const float* far = near + lanes;
          const float t = (tap->at & 255) / 256.f, weight = tap->weight;
          // A filtered sample keeps 1/16 byte. Fused sums of normalized samples settle the
          // exact half-byte ties of flat areas like the GPU.
          for (std::size_t k = 0; k < lanes; ++k)
            sum[k] = std::fma(std::round(near[k] + (far[k] - near[k]) * t) / (16 * 255), weight, sum[k]);
        }
        auto* out = dst.data() + i * dstNext + first * dstLine;
        for (std::size_t j = 0; j < used; ++j)
          for (std::size_t c = 0; c < 4; ++c)
            out[j * dstLine + c] = std::uint8_t(rgba8::toByte(sum[4 * j + c] / pixels[i].total));
      }
    }
  });
}

inline void directionalStreak(const Sampler& image, Pixels input, Output output, double amount,
                              bool vertical, const Sampler& reduced, Output crop) {
#ifdef QCUT_METAL_DIRECTIONAL
  const DirectionalParameters parameters{!vertical, false, 1, amount, 0, 1};
  const DirectionalKernel kernel(image, amount, !vertical);
  if (renderDirectionalMetal(image, input, {}, output, parameters, kernel)) return;
#endif
  streakSource(image, input, reduced, crop);
  streakFilter(image, reduced, crop, image, output, amount, vertical);
}

}  // namespace qcut::transitions::ae
