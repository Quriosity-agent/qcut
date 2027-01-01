#pragma once

#include "ae-layers.hpp"
#include "ae-raster.hpp"
#include "ae-transform.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::ae {

inline void convergingLens(const Sampler& image, Pixels src, Output dst, float convergence, float radius) {
  const float aspect = float(image.width) / image.height;
  const float size = radius * std::pow(1.6f, aspect - 1);
  const float curve = convergence * 203.0874f / (size * size);
  const float edge = .007f * size;
  parallelPass(image, dst, [&](float x, float y, std::size_t) {
    const float u = x / image.width - .5f, v = y / image.height - .5f;
    const float r2 = u * aspect * u * aspect + v * v;
    const float scale = 1 - curve * r2;
    const UV uv{.5f + u * scale, .5f + v * scale};
    if (!uv.inside()) return Color{};
    auto color = texture(image, src, uv);
    const float coverage = smoothStep(edge - .001f, edge + .001f, std::sqrt(r2));
    for (float& c : color) c *= 1 - coverage;
    return color;
  });
}

inline void edgeFilter(const Sampler& image, Pixels src, Output dst,
                       const RasterGrid* grid = nullptr) {
  auto luma = [](Color c) { return .299f * c[0] + .587f * c[1] + .114f * c[2]; };
  parallelPass(image, dst, [&](float x, float y, std::size_t offset) {
    const float left = std::max(x - 1, .5f), top = std::max(y - 1, .5f);
    const float right = std::min(x + 1, image.width - .5f), bottom = std::min(y + 1, image.height - .5f);
    auto value = [&](float col, float row) {
      auto color = readColor(src, 4 * (std::size_t(row) * image.width + std::size_t(col)));
      for (auto& v : color) v /= 255;
      return luma(color);
    };
    const float a = value(left, top), b = value(right, top);
    const float c = value(left, bottom), d = value(right, bottom);
    float dx = c + d - (a + b), dy = a + c - (b + d);
    if (dx == 0 && dy == 0) return readColor(src, offset);
    const float norm = std::min(std::abs(dx), std::abs(dy)) +
                       std::max((a + b + c + d) / 32, 1.f / 128);
    dx = std::clamp(dx / norm, -8.f, 8.f);
    dy = std::clamp(dy / norm, -8.f, 8.f);
    const auto tap = [&](float t) {
      if (grid) {
        const auto uv = grid->seed(std::size_t(x), std::size_t(y), true);
        const float u = std::fma(t, dx * (1.f / image.width), uv.u);
        const float v = std::fma(t, dy * (1.f / image.height), 1 - uv.v);
        return rgba8::sampleXY(image, src, u * image.width, v * image.height);
      }
      return rgba8::sampleXY(image, src, x + dx * t, y + dy * t);
    };
    auto inner = tap(-1.f / 6);
    const auto second = tap(1.f / 6);
    for (int i = 0; i < 4; ++i) inner[i] = (inner[i] + second[i]) * .5f;
    const float mid = luma(inner);
    // The additional range sample lies within one texel of the image origin.
    const float bound = luma(rgba8::sampleXY(image, src, x / image.width, image.height - 1 + y / image.height));
    if (mid >= std::min({a, b, c, d, bound}) && mid <= std::max({a, b, c, d, bound})) {
      const auto forward = tap(.5f), backward = tap(-.5f);
      for (int i = 0; i < 4; ++i) inner[i] = (inner[i] * 2 + forward[i] + backward[i]) * .25f;
    }
    for (auto& v : inner) v = rgba8::toByte(v);
    return inner;
  });
}

enum class LensAxis { Horizontal, Diagonal };

#ifdef QCUT_METAL_FXAA
bool metalPincushion(const Sampler&, Pixels, Output, float radial, float curve);
#endif

template<class Sample>
void radialLensPass(const Sampler& image, Output dst, float fov, bool inverse,
                    std::vector<std::uint8_t>& scratch, UV center, LensAxis axis, Sample sample,
                    [[maybe_unused]] Pixels input = {}) {
  const double f = fov / 180.;
  const bool diagonal = axis == LensAxis::Diagonal;
  const float axisScale = diagonal ? float(image.width * image.width) /
      (image.width * image.width + image.height * image.height) : 1.f;
  float linear = inverse ? 14.77 * std::pow(f, 10) + 2.7 * f * f * f : 0;
  if (diagonal && inverse && fov > 150)
    linear = 218.48 * std::pow(f, 73.79) - 54.266 + 69.83 * f;
  const float curve = inverse ? 3.82 * std::pow(f, 2.54) + .529 * f : f <= .5 ? 22.759 * std::pow(f, 3.167) + .431 * f :
      std::pow(1.6583124 + 9.085 * (f - .5) + 1914.57 * std::pow(f - .5, 6.15), 2);
  const bool centered = inverse && !diagonal && center.u == .5f && center.v == .5f;
#ifdef QCUT_METAL_FXAA
  if (centered && !input.empty() && metalPincushion(image, input, dst, linear, curve)) return;
#endif
  scratch.resize(dst.size());
  if (centered) {
    const RasterGrid grid(image);
    const float aspect = float(image.height) / image.width;
    parallelPass(image, scratch, [&](float x, float y, std::size_t) {
      const auto uv = grid.seed(std::size_t(x), std::size_t(y), true);
      const float u = uv.u - .5f, v = uv.v - .5f;
      const float dy = v * aspect;
      const float r2 = std::fma(dy, dy, u * u);
      const float scale = 1 / std::fma(curve, r2, std::fma(linear, std::sqrt(r2), 1.f));
      // Half subtexels round up in the original bottom-origin texture.
      const auto snap = [&](float offset, float extent) {
        return std::round(std::fma(offset, scale, .5f) * extent * 256) / (extent * 256);
      };
      return sample(UV{snap(u, image.width), 1 - snap(v, image.height)});
    });
    edgeFilter(image, scratch, dst, &grid);
    return;
  }
  parallelPass(image, scratch, [&](float x, float y, std::size_t) {
    const float u = x / image.width - center.u, v = y / image.height - center.v;
    const float dy = v * image.height / image.width;
    const float r2 = (u * u + dy * dy) * axisScale;
    const float scale = inverse ? 1 + linear * std::sqrt(r2) + curve * r2 : 1 - curve * r2;
    if (scale <= 0) return Color{};
    const UV uv{center.u + u / scale, center.v + v / scale};
    return uv.inside() ? sample(uv) : Color{};
  });
  edgeFilter(image, scratch, dst);
}

inline void radialLens(const Sampler& image, Pixels src, Output dst, float fov, bool inverse,
                       std::vector<std::uint8_t>& scratch, UV center = {.5f, .5f}, LensAxis axis = LensAxis::Horizontal) {
  radialLensPass(image, dst, fov, inverse, scratch, center, axis,
                 [&](UV uv) { return samplePlate(image, src, uv); }, src);
}

inline void channelShake(const Sampler& image, Pixels src, Output dst, double time,
                         float amplitude, float frequency, float redScale) {
  const double phase = time * frequency * 3.141592653589793;
  const float extent = amplitude * std::min(image.width, image.height) * (192.f / 1080);
  const float dx = extent * (.25 * std::cos(phase) + .16 * std::sin(phase * 1.5) + .09 * std::cos(phase * 2.5));
  const float dy = extent * (.25 * std::sin(phase) + .16 * std::cos(phase * 1.5) + .09 * std::sin(phase * 2.5));
  parallelPass(image, dst, [&](float x, float y, std::size_t) {
    auto sample = [&](float scale) {
      return texture(image, src, {mirror((x + dx * scale) / image.width), mirror((y - dy * scale) / image.height)});
    };
    auto color = sample(1);
    if (redScale != 1) {
      const auto red = sample(redScale);
      color[0] = red[0];
      color[3] = std::max(color[3], red[3]);
    }
    return color;
  });
}

}  // namespace qcut::transitions::ae
