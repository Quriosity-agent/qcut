#pragma once

#include "camera-scenes.hpp"
#include "noise-sine.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::camera {
inline float latticeNoise(float x, float y) {
  // Cover the lightning band and the scrolling 20x20 displacement field.
  const int i = std::clamp(int(std::floor(x)), -51, 22);
  const int j = std::clamp(int(std::floor(y)), -16, 22);
  x = smoothStep(0, 1, x - i);
  y = smoothStep(0, 1, y - j);
  // A single batch keeps sine precision consistent across camera poses.
  static const auto grid = [] {
    std::array<float, 76 * 40> g{};
    for (int j = -16; j < 24; ++j)
      for (int i = -51; i < 25; ++i)
        g[(j + 16) * 76 + i + 51] = std::fma(float(j), 78.233f, i * 12.9898f);
    noiseSine(g);
    for (auto& a : g) {
      a *= 43758.5453123f;
      a -= std::floor(a);
    }
    return g;
  }();
  auto val = [](int a, int b) { return grid[(b + 16) * 76 + a + 51]; };
  return std::lerp(std::lerp(val(i, j), val(i + 1, j), x),
                   std::lerp(val(i, j + 1), val(i + 1, j + 1), x), y);
}

// The same noise as the displacement shader rounds it. Metal's fast math evaluates
// a * (1 - s) + b * s + (c - a) * t * (1 - s) + (d - b) * s * t with both differences taken
// before the hash h loses its integer part: c - a becomes h - (floor(h) + a). The error, up
// to 1/512, moves a sharp edge by a visible part of a pixel.
inline float displacementNoise(float x, float y) {
  constexpr int side = 23;
  static const auto cells = [] {
    std::array<float, (side + 1) * (side + 1)> hash{};
    for (int j = 0; j <= side; ++j)
      for (int i = 0; i <= side; ++i)
        hash[j * (side + 1) + i] = std::fma(float(j), 78.233f, i * 12.9898f);
    noiseSine(hash);
    for (auto& h : hash) h *= 43758.5453123f;
    auto minus = [](float h, float value) { return h - (std::floor(h) + value); };
    std::array<std::array<float, 4>, side * side> cells{};
    for (int j = 0; j < side; ++j)
      for (int i = 0; i < side; ++i) {
        const float* h = &hash[j * (side + 1) + i];
        const float a = h[0] - std::floor(h[0]), b = h[1] - std::floor(h[1]);
        cells[j * side + i] = {a, b - a, minus(h[side + 1], a), minus(h[side + 2], b)};
      }
    return cells;
  }();
  const int i = std::clamp(int(std::floor(x)), 0, side - 1);
  const int j = std::clamp(int(std::floor(y)), 0, side - 1);
  const float s = smoothStep(0, 1, x - i), t = smoothStep(0, 1, y - j);
  const auto& [a, across, down, downNext] = cells[j * side + i];
  return std::fma(t, std::fma(1 - s, down, s * downNext), std::fma(s, across, a));
}

inline void ripple(const Sampler& image, Pixels a, Pixels b, Output out,
                   std::vector<std::uint8_t>& plane, std::vector<std::uint8_t>& post, float ms) {
  const float amount = ms <= 1210 ? sine(phaseAt(ms, 200, 400))
                                  : 1 - std::sin(pi * .5f * phaseAt(ms, 1200, 600));
  const float transfer = cubic(phaseAt(ms, 600, 600));
  constexpr int size = Scene::extent;
  const Sampler working(size, size);
  Scene scene({0, 0, 10}, Composite::Replace);
  scene.add(a, {}, X * 5, Y * 5);
  scene.drawSquare(plane, true, [&](const depth::Face&, float u, float v) {
    const float drift = ms * .0005f;
    const float wave = displacementNoise(u * 20 + drift, (1 - v) * 20 + drift);
    const float x = std::clamp(u + wave * amount * .2f, 0.f, 1.f);
    const float y = std::clamp(v - wave * amount * .2f, 0.f, 1.f);
    const float dx = (u - .5f) * amount * .02f;
    const float dy = (v - .5f) * amount * .02f;
    auto rgb = [&](Pixels src) {
      auto sample = [&](float s, float t) {
        return rgba8::sampleXY(image, src, s * image.width, t * image.height);
      };
      return Color{sample(x + dx, y + dy)[0], sample(x, y)[1], sample(x - dx, y - dy)[2], 1};
    };
    auto c = rgb(transfer < 1 ? a : b);
    if (transfer > 0 && transfer < 1) {
      const auto to = rgb(b);
      for (unsigned k = 0; k < 3; ++k) c[k] = rgba8::mix(c[k], to[k], transfer);
    }
    // The cross-fade works on filtered texels, which keep 1/16 byte. Only its
    // result is rounded, when the surface is stored.
    for (auto& k : c) k = rgba8::toByte(k);
    return c;
  });

  // The luminance pass holds phase at 0.1 and frequency at 20 throughout the
  // envelope. Its four harmonics yield a fixed gain at full amplitude.
  const float exposure = 1 + amount * .13220745f;
  post.resize(plane.size());
  ae::parallelPass(working, post, [&](float x, float y, std::size_t i) {
    const float dx = x - size / 2, dy = y - size / 2;
    const float shift = std::sqrt(dx * dx + dy * dy) * amount * .02f;
    auto c = readColor(plane, i);
    c[0] = Scene::sample(working, plane, x + shift, y - shift)[0];
    c[2] = Scene::sample(working, plane, x - shift, y + shift)[2];
    for (unsigned k = 0; k < 3; ++k) c[k] *= exposure;
    return c;
  });
  ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
    return Scene::sample(working, post, x * size / image.width, y * size / image.height);
  });
}
}  // namespace qcut::transitions::camera
