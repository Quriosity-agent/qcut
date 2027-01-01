#pragma once

#include "sequence-color-cube.hpp"
#include "sequence-light-blur.hpp"
#include "sequence-pipeline.hpp"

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
        const auto bg = scale == 1
                            ? readColor(background, i)
                            : sequence::sample(image, background, .5f + (u - .5f) / scale,
                                               .5f + (v - .5f) / scale);
        const float q = fill * sequence::sample(mask, matte, {u, v})[0] / 255 * (1 - c[3] / 255);
        for (int j = 0; j < 3; ++j) c[j] += q * bg[j];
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
  static Color screen(Color a, Color b) {
    for (int k = 0; k < 4; ++k)
      a[k] = sequence::toByte(std::fma(a[k] / 255 - 1, 1 - b[k] / 255, 1.f));
    return a;
  }
};

}  // namespace qcut::transitions
