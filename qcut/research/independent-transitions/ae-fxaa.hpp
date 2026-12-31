#pragma once

#include "ae-layers.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::ae {

inline void fxaa(const Sampler& image, Pixels input, Output out) {
  const auto luma = [](const Color& c) {
    const float level = .299f * (c[0] / 255) + .587f * (c[1] / 255) + .114f * (c[2] / 255);
    // The shader multiplies by the reciprocal root. One ULP can move a trace
    // across the quarter-gradient threshold on a dark transparent edge.
    return level > 0 ? level * (1.f / std::sqrt(level)) : 0.f;
  };
  parallelPass(image, out, [&](float x, float y, std::size_t i) {
    const auto original = readColor(input, i);
    const auto at = [&](int dx, int dy) {
      const auto col = std::clamp(int(x) + dx, 0, int(image.width) - 1);
      const auto row = std::clamp(int(y) + dy, 0, int(image.height) - 1);
      return luma(readColor(input, (row * image.width + col) * 4));
    };
    const float c = luma(original), n = at(0,-1), s = at(0,1), w = at(-1,0), e = at(1,0);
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
        const float u = x + nx/2 + (alongX ? direction * hit.distance : 0);
        const float v = y + ny/2 + (alongX ? 0 : direction * hit.distance);
        hit.delta = luma(image.sampleXY(input, u, v)) - mid;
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
    const float shift = std::nearbyint(256 * std::max(offset, .75f * (sub * sub))) / 256;
    auto result = mixColor(original, readColor(input, (std::clamp(int(y+ny), 0, int(image.height)-1)
        * image.width + std::clamp(int(x+nx), 0, int(image.width)-1)) * 4), shift);
    for (auto& value : result) value = rgba8::toByte(rgba8::filtered(value));
    return result;
  });
}

}  // namespace qcut::transitions::ae
