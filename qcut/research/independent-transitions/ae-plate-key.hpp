#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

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
        return image.sampleXY(work, x + delta * dx, y + delta * dy)[3];
      };
      const float nw = sample(-1, -1), sw = sample(-1, 1);
      const float ne = sample(1, -1), se = sample(1, 1);
      const float gx = ne + se - nw - sw + 2 * (sample(1, 0) - sample(-1, 0));
      const float gy = sw + se - nw - ne + 2 * (sample(0, 1) - sample(0, -1));
      if (gx * gx + gy * gy > .9f * 255 * 255)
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
    return std::clamp(2.5f * (level - .4f), 0.f, 1.f);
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
