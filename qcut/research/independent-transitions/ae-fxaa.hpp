#pragma once

#include "ae-layers.hpp"
#include "sampling-rgba8.hpp"
#include <vector>

namespace qcut::transitions::ae {

#ifdef QCUT_METAL_FXAA
bool metalFxaa(const Sampler& image, Pixels input, Output out, unsigned width, unsigned height);
#endif

// Some materials keep the authored FXAA texel size even when the input is resized.
template<unsigned referenceWidth = 0, unsigned referenceHeight = 0>
inline void fxaa(const Sampler& image, Pixels input, Output out) {
  static_assert((referenceWidth == 0) == (referenceHeight == 0));
#ifdef QCUT_METAL_FXAA
  if (metalFxaa(image, input, out, referenceWidth, referenceHeight)) return;
#endif
  constexpr bool fixedViewport = referenceWidth != 0;
  const float dxScale = fixedViewport ? float(image.width) / referenceWidth : 1.f;
  const float dyScale = fixedViewport ? float(image.height) / referenceHeight : 1.f;
  const auto luma = [](const Color& c) {
    const float level = .299f * (c[0] / 255) + .587f * (c[1] / 255) + .114f * (c[2] / 255);
    // The shader multiplies by the reciprocal root. One ULP can move a trace
    // across the quarter-gradient threshold on a dark transparent edge.
    return level > 0 ? level * (1.f / std::sqrt(level)) : 0.f;
  };
  const auto shade = [&](float x, float y, std::size_t i, std::span<const float> levels,
                         std::size_t origin) {
    const auto original = readColor(input, i);
    const auto index = [&](int dx, int dy) {
      const auto col = std::clamp(int(x) + dx, 0, int(image.width) - 1);
      const auto row = std::clamp(int(y) + dy, 0, int(image.height) - 1);
      return row * image.width + col;
    };
    const auto at = [&](int dx, int dy) {
      if constexpr (fixedViewport)
        return luma(rgba8::sampleBytesXY(image, input, x + dx * dxScale, y + dy * dyScale));
      return levels[index(dx, dy) - origin];
    };
    const float c = fixedViewport ? luma(original) : levels[i / 4 - origin];
    const float n = at(0,-1), s = at(0,1), w = at(-1,0), e = at(1,0);
    const auto [low, high] = std::minmax({c, n, s, w, e});
    const float contrast = high - low;
    if (contrast < std::max(.0312f, high * .125f)) return original;

    const float nw = at(-1,-1), ne = at(1,-1), sw = at(-1,1), se = at(1,1);
    const float horizontal = std::abs(nw+sw-2*w) + 2*std::abs(n+s-2*c) + std::abs(ne+se-2*e);
    const float vertical = std::abs(nw+ne-2*n) + 2*std::abs(w+e-2*c) + std::abs(sw+se-2*s);
    const bool alongX = horizontal >= vertical;
    const float first = alongX ? s : w, second = alongX ? n : e;
    const bool negative = std::abs(first-c) >= std::abs(second-c);
    const float neighbor = negative ? first : second;
    const float nx = alongX ? 0 : negative ? -1 : 1;
    const float ny = alongX ? (negative ? 1 : -1) : 0;
    const float mid = (neighbor + c) * .5f;
    const float threshold = std::abs(neighbor - c) * .25f;
    struct End { float distance, delta; };
    const auto trace = [&](float direction) {
      End hit{};
      for (float step : {1.f, 1.f, 2.f, 2.f, 2.f, 4.f, 8.f}) {
        hit.distance += step;
        if constexpr (fixedViewport) {
          const float u = x + (nx/2 + (alongX ? direction * hit.distance : 0)) * dxScale;
          const float v = y + (ny/2 + (alongX ? 0 : direction * hit.distance)) * dyScale;
          hit.delta = luma(rgba8::sampleBytesXY(image, input, u, v)) - mid;
        } else {
          // Whole steps along a screen-space edge, exactly half a pixel across it.
          // Interpolate RGB before the nonlinear luminance transform.
          const int distance = int(direction * hit.distance);
          const int dx = alongX ? distance : 0, dy = alongX ? 0 : distance;
          const auto a = readColor(input, 4 * index(dx, dy));
          const auto b = readColor(input, 4 * index(dx + int(nx), dy + int(ny)));
          hit.delta = luma(mixColor(a, b, .5f)) - mid;
        }
        if (std::abs(hit.delta) >= threshold) break;
      }
      return hit;
    };
    const auto a = trace(alongX ? -1 : 1), b = trace(alongX ? 1 : -1);
    const auto near = a.distance < b.distance ? a : b;
    const float offset = (near.delta < 0) != (c < mid)
        ? .5f - near.distance / (a.distance + b.distance) : 0;
    const float local = (2 * ((n + s) + (e + w)) + (nw + sw) + (ne + se)) * (1.f / 12);
    const float sub = smoothStep(0, contrast, std::abs(local-c));
    const float amount = std::max(offset, .75f * (sub * sub));
    if constexpr (fixedViewport) {
      auto pixel = rgba8::sampleBytesXY(image, input, x + nx * amount * dxScale, y + ny * amount * dyScale);
      for (auto& channel : pixel) channel = rgba8::toByte(channel / 255);
      return pixel;
    }
    const float shift = std::nearbyint(256 * amount) / 256;
    auto result = mixColor(original, readColor(input, 4 * index(int(nx), int(ny))), shift);
    for (auto& value : result) value = rgba8::toByte(rgba8::filtered(value));
    return result;
  };
  if constexpr (fixedViewport) {
    parallelPass(image, out, [&](float x, float y, std::size_t i) { return shade(x, y, i, {}, 0); });
  } else {
    // Screen-space neighbors share texels. A one-row halo keeps each tile independent.
    constexpr std::size_t tilePixels = 16384;
    parallelRows<tilePixels, 4096>(image, [&](std::size_t begin, std::size_t end) {
      std::vector<float> levels;
      // Serial backends pass all rows at once. Bound scratch space there too.
      const auto rows = std::max<std::size_t>(1, tilePixels / image.width);
      for (auto top = begin; top < end; top += rows) {
        const auto bottom = std::min(end, top + rows);
        const auto origin = (top ? top - 1 : 0) * image.width;
        const auto limit = std::min(image.height, bottom + 1) * image.width;
        levels.resize(limit - origin);
        for (auto k = origin; k < limit; ++k)
          levels[k - origin] = luma(readColor(input, k * 4));
        auto pixel = [&](float x, float y, std::size_t i) {
          return shade(x, y, i, levels, origin);
        };
        passRows(image, out, pixel, top, bottom);
      }
    });
  }
}

}  // namespace qcut::transitions::ae
