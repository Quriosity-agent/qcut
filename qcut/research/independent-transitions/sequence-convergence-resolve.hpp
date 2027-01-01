#pragma once

#include "ae-raster.hpp"
#include "sequence-color-cube.hpp"
#include "sequence-light-blur.hpp"
#include "sequence-pipeline.hpp"
#include <vector>

namespace qcut::transitions {

struct ConvergenceResolve {
  Pixels outgoing, incoming, background, grade, sparks, matte;
  float leftGrade, rightGrade, scale, fill;

#ifdef QCUT_METAL_CONVERGENCE
  bool metal(const Sampler& image, Output out) const;
#endif

  void render(const Sampler& image, Output out) const {
#ifdef QCUT_METAL_CONVERGENCE
    if (metal(image, out)) return;
#endif
    const Sampler flecks(720, 720), mask(500, 500);
    const float aspect = double(image.width) / (image.height + .001);
    const float horizontalScale = (1.f / (scale * aspect)) * aspect;
    const auto axis = [&](std::size_t length, std::size_t across) {
      return fill > 0 ? ae::RasterGrid::risingAxis(length, across) : std::vector<float>{};
    };
    const auto horizontal = axis(image.width, image.height);
    const auto vertical = axis(image.height, image.width);
    sequenceLightPass<4096>(image, out, [&](float x, float y, std::size_t i) {
      const float u = x / image.width, v = y / image.height;
      const auto uv = cover(image, u, v);
      const auto dust = sequence::sample(flecks, sparks, uv.u, uv.v);
      // Grading and sparks share a render target. Spark alpha also masks the backdrop.
      auto graded = [&](Pixels src, float intensity) {
        return screen(sequenceColorCube<true>(grade, readColor(src, i), intensity), dust);
      };
      auto c = graded(incoming, rightGrade);
      if (fill > 0 && c[3] < 255) {
        const float s = horizontal[std::size_t(x)], t = vertical[std::size_t(image.height - y)];
        const auto bg = scale == 1 ? readColor(background, i) : backdrop(image, s, t, horizontalScale);
        const float gate = sequence::sample(mask, matte, {s, t})[0] / 255;
        const float alpha = c[3] / 255;
        const float reciprocal = 1.f / std::max(.001f, alpha);
        for (int j = 0; j < 3; ++j) {
          const float masked = bg[j] / 255 * fill * gate;
          c[j] = 255 * sequence::mix(masked, c[j] / 255 * reciprocal, alpha);
        }
      }
      c = screen(graded(outgoing, leftGrade), c);
      c[3] = 255;
      return c;
    });
  }

  static ae::UV cover(const Sampler& image, float u, float v) {
    const float size = std::max(image.width, image.height);
    return {.5f + (u - .5f) * image.width / size, .5f + (v - .5f) * image.height / size};
  }

 private:
  Color backdrop(const Sampler& image, float u, float v, float horizontalScale) const {
    const float x = std::fma(u - .5f, horizontalScale, .5f) * image.width;
    const float y = (.5f + (v - .5f) / scale) * image.height;
    // Half-subtexel ties round up on the bottom-up surface.
    return sequence::sampleXY(image, background, x, image.height - std::floor(y * 256 + .5f) / 256);
  }

  static Color screen(Color a, Color b) {
    for (int k = 0; k < 4; ++k)
      a[k] = sequence::toByte(std::fma(a[k] / 255 - 1, 1 - b[k] / 255, 1.f));
    return a;
  }
};

}  // namespace qcut::transitions
