#pragma once

#include "ae-layers.hpp"
#include "sequence-pipeline.hpp"

namespace qcut::transitions {

class SequenceGaussian {
  struct Tap {
    std::ptrdiff_t lo, hi;
    float mix;
  };
 public:
  enum class Mode { MirrorOver, ClampReplace };

  // The shader accumulates paired taps before adding the center in normalized color.
  static void spread(const Sampler& input, Pixels pixels, const Sampler& output, Output dst,
                     float radius, bool horizontal) {
    constexpr float weights[] = {.20f, .19f, .17f, .15f, .13f, .11f, .08f, .05f, .02f};
    const float dx = horizontal ? radius / output.width : 0;
    const float dy = horizontal ? 0 : radius / output.height;
    ae::parallelPass(output, dst, [&](float x, float y, std::size_t) {
      const float u = x / output.width, v = y / output.height;
      const auto center = sequence::sample(input, pixels, u, v);
      Color sum{};
      float weight = weights[0];
      for (int i = 1; i <= 8; ++i) {
        for (int offset : {i, -i}) {
          const auto tap = sequence::sample(input, pixels, u + offset * dx, v + offset * dy);
          for (int k = 0; k < 4; ++k) sum[k] = std::fma(weights[i], tap[k] / 255, sum[k]);
        }
        weight += weights[i] * 2;
      }
      for (int k = 0; k < 4; ++k)
        sum[k] = sequence::toByte(std::fma(weights[0], center[k] / 255, sum[k]) / weight);
      return sum;
    });
  }

  static void pass(const Sampler& image, Pixels src, Output dst, float radius, bool horizontal,
                   Mode mode = Mode::MirrorOver) {
    constexpr float weights[] = {.133571f, .233308f, .135928f, .051383f, .012595f};
    constexpr float steps[] = {1.407333f, 3.294215f, 5.351806f, 7.302940f};
    // Each direction reuses a distinct target, with premultiplied source-over even at zero radius.
    const auto over = [&](Color c, std::size_t k) {
      if (mode == Mode::MirrorOver && c[3] < 255) {
        const float remaining = 1 - c[3] / 255;
        for (int i = 0; i < 4; ++i) c[i] += dst[k + i] * remaining;
      }
      return c;
    };
    if (!radius) {
      for (std::size_t k = 0; k < src.size(); k += 4) storeColor(dst, k, over(readColor(src, k), k));
      return;
    }
    const int size = horizontal ? image.width : image.height;
    const std::ptrdiff_t stride = horizontal ? 4 : 4 * image.width;
    std::vector<std::array<Tap, 8>> taps(size);
    for (int i = 0; i < size; ++i) {
      for (int j = 0; j < 8; ++j) {
        const float v = i + .5f + ((j & 1) ? -radius : radius) * steps[j / 2];
        float t = v;
        if (mode == Mode::MirrorOver) {
          t = size - std::abs(size - std::fmod(std::abs(v), 2.f * size));
          if (t == size) t = 0;
        }
        t = std::clamp(std::nearbyint(t * 256) / 256 - .5f, 0.f, float(size - 1));
        taps[i][j] = {(int(t) - i) * stride, (std::min(int(t) + 1, size - 1) - i) * stride,
                      t - int(t)};
      }
    }
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t k) {
      const auto& row = taps[int(horizontal ? x : y)];
      auto sum = readColor(src, k);
      for (auto& v : sum) v *= weights[0];
      for (int j = 0; j < 8; ++j) {
        const auto tap = row[j];
        auto c = mixColor(readColor(src, k + tap.lo), readColor(src, k + tap.hi), tap.mix);
        for (int i = 0; i < 4; ++i) sum[i] += c[i] * weights[1 + j / 2];
      }
      return over(sum, k);
    });
  }
};

}  // namespace qcut::transitions
