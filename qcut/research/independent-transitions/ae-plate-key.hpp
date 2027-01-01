#pragma once

#include "ae-layers.hpp"
#include "ae-chroma-key.hpp"
#include "ae-transform.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::ae {

struct PlateKey {
  float lower = 0, upper = 1, edge = 1, intensity = 1;

  static float average(Color pixel) {
    return (pixel[0] + pixel[1] + pixel[2]) / 3;
  }

  void soft(const Sampler& image, Pixels src, Output dst, Output work) const {
    parallelPass(image, work, [&](float, float, std::size_t i) {
      auto p = readColor(src, i);
      const float peak = std::max({p[0], p[1], p[2]});
      const float level = std::lerp(peak, average(p), intensity);
      if (level < lower * 255) return Color{};
      p[3] = std::min(255.f, (level - lower * 255) / (upper - lower));
      return p;
    });
    const float delta = std::nearbyint(std::min(image.width, image.height) * (256.f / 720)) / 256;
    parallelPass(image, dst, [&](float x, float y, std::size_t i) {
      auto p = readColor(work, i);
      const auto sample = [&](int dx, int dy) {
        return rgba8::filtered(image.sampleXY(work, x + delta * dx, y + delta * dy)[3]);
      };
      const float nw = sample(-1, -1), sw = sample(-1, 1);
      const float ne = sample(1, -1), se = sample(1, 1);
      // Keep opposite taps paired in normalized space. An exact Sobel tie
      // can cross the edge threshold when evaluated in byte space.
      const float gx = (ne - nw) + (se - sw) + 2 * (sample(1, 0) - sample(-1, 0));
      const float gy = (sw - nw) + (se - ne) + 2 * (sample(0, 1) - sample(0, -1));
      if (smoothStep(.8f, 1.f, gx * gx + gy * gy) > .5f)
        p[3] = std::min(p[3], 255 * smoothStep(0, edge * 255, average(p)));
      return p;
    });
  }

  static float coverage(Color p, bool white) {
    const float luma = (.299f * p[0] + .587f * p[1] + .114f * p[2]) / 255;
    const float contrast = white ? 1 - luma : luma;
    const float u = std::clamp(.492f * (p[2] / 255 - luma), -.5f, .5f);
    const float v = std::clamp(.877f * (p[0] / 255 - luma), -.5f, .5f);
    const float chroma = std::max(0.f, 2 * std::sqrt(u * u + v * v) - .09f);
    const float color = chroma / (white ? std::max(.1f, .19f - .1f * luma) : .19f);
    const float level = std::max(color * color, (contrast - .648f) / .07f);
    return std::clamp(std::min(2.5f * (level - .4f), 1.25f * (level - .2f)), 0.f, 1.f);
  }

  static void smoothKey(const Sampler& image, Pixels src, Output dst,
                         std::vector<std::uint8_t>& scratch, bool white, float smoothness,
                         const ChromaKey* key = nullptr) {
    // The pair of shared portrait surfaces can host passes 1+2 or 2+3.
    const Sampler plane(720, 1280);
    const bool early = key && key->keyOnPlane;
    const auto& input = early ? plane : image;
    const auto& output = early ? image : plane;
    const int radius = int(smoothness * 1.1f * 720 * .014f);
    const int rows = int(smoothness * 1.1f * std::min(output.width, output.height) * .014f);
    if (!key && smoothness == 0) return neutral(image, src, dst, white);
    const std::size_t bytes = plane.width * plane.height * 4;
    scratch.resize(bytes * 2);
    Output blur{scratch.data(), bytes}, shared{scratch.data() + bytes, bytes};
    Output mask = early ? shared : dst;
    parallelPass(input, mask, [&](float x, float y, std::size_t i) {
      const auto p = early ? texture(image, src, {x / input.width, y / input.height}) : readColor(src, i);
      const float a = key ? key->coverage(p) : coverage(p, white);
      return Color{a * 255, 0, 0, 255};
    });
    const int size = 2 * radius + 1;
    parallelPass(plane, blur, [&](float x, float y, std::size_t) {
      float sum = 0, low = 255, high = 0;
      for (int j = -radius; j <= radius; ++j) {
        const float a = early
            ? mask[(int(y) * plane.width + std::clamp(int(x) + j, 0, int(plane.width - 1))) * 4]
            : texture(image, mask, {(x + j) / plane.width, y / plane.height})[0];
        sum += a;
        low = std::min(low, a);
        high = std::max(high, a);
      }
      return Color{sum / size, high, low, 255};
    });
    const float center = 255 * (.5f + smoothness * 1.1f / 3);
    Output vertical = early ? dst : shared;
    parallelPass(output, vertical, [&](float x, float y, std::size_t i) {
      const auto mid = early ? texture(plane, blur, {x / output.width, y / output.height})
                             : readColor(blur, i);
      float sum = 0, low = mid[2], high = low;
      for (int j = -rows; j <= rows; ++j) {
        const int row = std::clamp(int(y) + j, 0, int(output.height - 1));
        const float a = early
            ? texture(plane, blur, {x / output.width, (y + j) / output.height})[0]
            : blur[(row * plane.width + std::size_t(x)) * 4];
        sum += a;
        low = std::min(low, a);
        high = std::max(high, a);
      }
      const float average = sum / (2 * rows + 1);
      const float a = std::clamp(center + (average - center) * (1 + rows * .2f), low, high);
      const float weight = std::min(1.f, 7 * 1.1f * smoothness);
      return Color{0, 0, 0, std::lerp(std::min(mid[0], a), a, weight)};
    });
    parallelPass(image, dst, [&](float x, float y, std::size_t i) {
      auto p = readColor(src, i);
      const float a = early ? vertical[i + 3] : texture(plane, vertical, {x / image.width, y / image.height})[3];
      for (auto& v : p) v *= a / 255;
      if (key) p[3] = a;
      return p;
    });
  }

  static void neutral(const Sampler& image, Pixels src, Output dst, bool white) {
    parallelPass(image, dst, [&](float, float, std::size_t i) {
      auto p = readColor(src, i);
      float alpha = std::nearbyint(coverage(p, white) * 255);
      for (auto& c : p) c *= alpha / 255;
      return p;
    });
  }
};

}  // namespace qcut::transitions::ae
