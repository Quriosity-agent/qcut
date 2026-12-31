#pragma once

#include "ae-raster.hpp"
#include "ae-turbulence.hpp"

namespace qcut::transitions::hologram {

using Noise = ae::Turbulence;

inline Noise::Pair gradient(float x, float y, float phase) {
  const float seed = Noise::phaseSeed(x, y);
  const float tick = phase + seed;
  const auto sample = [&](float t) {
    const auto v = Noise::hash(x, y, std::fma(t, 4.412f, 34.532f) + .3973f, 15.434f);
    // The scalar scan hashes the biased X first. A one-byte difference in
    // the scan can move a displaced pixel several columns at full resolution.
    const float sum = (v[0] + .523f) + v[1];
    return Noise::Pair{Noise::fraction(std::fma(sum, v[1], seed)),
                       Noise::fraction(std::fma(sum, v[0], seed))};
  };
  auto a = sample(std::floor(tick)), b = sample(std::floor(tick) + 1);
  for (int i = 0; i < 2; ++i) a[i] = 2 * rgba8::mix(a[i], b[i], Noise::fraction(tick)) - 1;
  return a;
}

inline float fade(float t) {
  return t * t * t * std::fma(t, std::fma(t, 6.f, -15.f), 10.f);
}

inline void spectrum(const Sampler& image, float phase, std::vector<std::uint8_t>& scans) {
  const ae::RasterGrid grid(image);
  const float side = std::min(image.width, image.height);
  const float w = 720.f * image.width / side * .01f, h = 720.f * image.height / side * .01f;
  constexpr float pitch = 10, fine = pitch * .0001f;
  const float ratio = float(image.height) / image.width, back = float(image.width) / image.height;

  // Even at zero rotation the shader scales about the center in square
  // coordinates, then maps back before applying the lattice offset.
  std::vector<Noise::Cell> columns(image.width);
  for (std::size_t i = 0; i < image.width; ++i) {
    const float centered = std::fma(grid.columns[i][0], 1 / pitch, -.5f);
    const float x = (centered + .5f - 10) * w;
    const float u = Noise::fraction(x);
    columns[i] = {int(std::floor(x)), u, fade(u)};
  }

  scans.resize(image.width * image.height);
  ae::parallelRows<16384>(image, [&](std::size_t start, std::size_t end) {
    for (std::size_t j = start; j < end; ++j) {
      const float centered = std::fma(grid.rows[j][0], ratio / fine, -.5f);
      const float y = std::fma(centered + .5f, back, -10.f) * h;
      const float v = Noise::fraction(y), down = fade(v);
      Noise::Pair corners[2][2];
      for (std::size_t i = 0; i < image.width; ++i) {
        const auto [cell, u, across] = columns[i];
        if (!i || cell != columns[i - 1].index) {
          for (int a = 0; a < 2; ++a)
            for (int b = 0; b < 2; ++b)
              corners[b][a] = gradient(cell + a, std::floor(y) + b, phase);
        }
        const auto row = [&](int b) {
          const auto dot = [&](int a) {
            const auto& g = corners[b][a];
            return std::fma(g[1], v - b, g[0] * (u - a));
          };
          return rgba8::mix(dot(0), dot(1), across);
        };
        const float g = rgba8::mix(row(0), row(1), down);
        const float value = std::clamp((.5f + g * .5f) + .04f, 0.f, 1.f);
        scans[j * image.width + i] = rgba8::toByte(value);
      }
    }
  });
}

}  // namespace qcut::transitions::hologram
