#pragma once

#include "ae-gaussian.hpp"

namespace qcut::transitions::ae {

// A directional blur in one draw: every target pixel taps the reduced RGBA8 texture
// itself, and only the normalized sum is stored. Taps outside the texture are dropped.
inline void streakFilter(const Sampler& full, const Sampler& from, Pixels src, const Sampler& to,
                         Output dst, float amount, bool vertical, bool glow = false) {
  const auto along = [&](const Sampler& size) { return vertical ? size.height : size.width; };
  const auto across = [&](const Sampler& size) { return vertical ? size.width : size.height; };
  const float extent = along(from);
  const float scale = GaussianBlur::radiusFor(full, 1000) / along(full);
  const float falloff = glow ? 3.125f : 4.5f * scale * scale;
  const float count = GaussianBlur::directionalSamples(amount);
  const float radius = scale * amount / 1000 * extent;

  // The texture unit snaps to 1/256 texel; the clamp repeats the edge texels.
  const auto address = [](float at, std::size_t size) {
    return std::clamp(int(std::nearbyint(at * 256)) - 128, 0, int(size - 1) * 256);
  };
  struct Tap {
    int at;
    float weight;
  };
  struct Step {
    std::size_t end;
    float total;
  };
  std::vector<float> weights;
  for (int i = 1; i <= count; ++i) {
    const float t = i / count;
    weights.push_back(std::exp(-falloff * t * t));
  }
  std::vector<Step> steps(along(to));
  std::vector<Tap> taps;
  taps.reserve(steps.size() * (2 * weights.size() + 1));
  for (std::size_t i = 0; i < steps.size(); ++i) {
    const float center = (i + .5f) / steps.size() * extent;
    float total = 1;
    taps.push_back({address(center, along(from)), 1});
    for (std::size_t j = 0; j < weights.size(); ++j) {
      const float move = (j + 1) / count * radius;
      for (const float at : {center - move, center + move}) {
        if (at < 0 || at > extent) continue;
        taps.push_back({address(at, along(from)), weights[j]});
        total += weights[j];
      }
    }
    steps[i] = {taps.size(), total};
  }

  // Strips of lines along the blur share every tap address. One spare texel ends each line.
  constexpr std::size_t strip = 16, lanes = 4 * strip;
  const std::size_t next = vertical ? 4 * from.width : 4, side = vertical ? 4 : 4 * from.width;
  const std::size_t down = vertical ? 4 * to.width : 4, aside = vertical ? 4 : 4 * to.width;
  parallelRows<1>(Sampler(1, (across(to) + strip - 1) / strip), [&](std::size_t begin, std::size_t end) {
    std::vector<float> texels((along(from) + 1) * lanes);
    for (std::size_t first = begin * strip; first < std::min(end * strip, across(to)); first += strip) {
      const std::size_t used = std::min(strip, across(to) - first);
      // Interpolation across the blur, in 1/16 byte, is common to all taps of a line.
      for (std::size_t j = 0; j < used; ++j) {
        const int at = address((first + j + .5f) / across(to) * across(from), across(from));
        const auto* near = src.data() + (at >> 8) * side;
        const auto* far = near + ((at & 255) ? side : 0);
        for (std::size_t i = 0; i < along(from); ++i)
          for (int c = 0; c < 4; ++c)
            texels[i * lanes + 4 * j + c] =
                (near[i * next + c] * (256 - (at & 255)) + far[i * next + c] * (at & 255)) / 16.f;
      }
      const Tap* tap = taps.data();
      for (std::size_t i = 0; i < steps.size(); ++i) {
        std::array<float, lanes> sum{};
        for (const auto* last = taps.data() + steps[i].end; tap != last; ++tap) {
          const float* near = &texels[(tap->at >> 8) * lanes];
          const float* far = near + lanes;
          const float t = (tap->at & 255) / 256.f, weight = tap->weight;
          // The filtered sample keeps 1/16 byte. Fused sums of normalized samples decide
          // the exact half-byte ties of flat areas like the GPU.
          for (std::size_t k = 0; k < lanes; ++k)
            sum[k] = std::fma(std::round(near[k] + (far[k] - near[k]) * t) / (16 * 255), weight, sum[k]);
        }
        auto* out = dst.data() + i * down + first * aside;
        for (std::size_t j = 0; j < used; ++j)
          for (int c = 0; c < 4; ++c)
            out[j * aside + c] = std::uint8_t(rgba8::toByte(sum[4 * j + c] / steps[i].total));
      }
    }
  });
}

}  // namespace qcut::transitions::ae
