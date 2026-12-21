#pragma once

#include "ae-blend.hpp"
#include "ae-layers.hpp"

namespace qcut::transitions {

class PearlBlur {
  struct Tap {
    int first, second;
    float fraction;
  };
  struct Axis {
    std::array<Tap, 9> taps;
    bool negative, positive;
  };
  Sampler image_;
  AEInputs inputs_;
  std::vector<Axis> columns_, rows_;

  static void plan(std::span<Axis> axis, int stride, float step) {
    const int size = int(axis.size());
    const float radius = step * 4;
    for (int i = 0; i < size; ++i) {
      auto& dst = axis[i];
      // Keep the normalized sample and fused operations. Rounding the UV to
      // pixel coordinates first changes which axial taps lie on the aperture.
      const float uv = (i + .5f) / size;
      const auto include = [&](float move) {
        const float limit = std::fma(uv, float(size), move);
        const float diff = std::fma(uv, float(size), -limit);
        return std::abs(diff) <= radius;
      };
      dst.negative = include(-radius);
      dst.positive = include(radius);
      for (int k = -4; k <= 4; ++k) {
        const float x = std::clamp(std::nearbyint((i + k * step) * 256) / 256, 0.f, size - 1.f);
        const int a = int(x);
        dst.taps[k + 4] = {a * stride, std::min(size - 1, a + 1) * stride, x - a};
      }
    }
  }

#if defined(__clang__)
  using Sample = float __attribute__((ext_vector_type(4)));

  static Sample load(Pixels src, int offset) {
    using Bytes = unsigned char __attribute__((ext_vector_type(4)));
    Bytes values;
    __builtin_memcpy(&values, src.data() + offset, sizeof(values));
    return __builtin_convertvector(values, Sample);
  }

  static Sample lerp(Sample a, Sample b, float t) { return a + (b - a) * t; }
#else
  using Sample = Color;
  static Sample load(Pixels src, int offset) { return readColor(src, offset); }
  static Sample lerp(Sample a, Sample b, float t) { return mixColor(a, b, t); }
#endif

  static Color defocus(Pixels src, const Axis& cols, const Axis& rows,
                       float threshold, std::size_t offset) {
    Sample rgb{};
    const auto add = [&](int x, int y) {
      const auto& u = cols.taps[x + 4];
      const auto& v = rows.taps[y + 4];
      const auto a = lerp(load(src, v.first + u.first),
                          load(src, v.first + u.second), u.fraction);
      const auto b = lerp(load(src, v.second + u.first),
                          load(src, v.second + u.second), u.fraction);
      const auto sample = lerp(a, b, v.fraction);
      const float gain = sample[0] + sample[1] + sample[2] > 765 * threshold ? 1 + threshold : 1;
#if defined(__clang__)
      rgb += sample * gain;
#else
      for (int k = 0; k < 3; ++k) rgb[k] += sample[k] * gain;
#endif
    };
    // The 45 interior taps always survive the circular clip.
    for (int y = -3; y <= 3; ++y) {
      const int end = std::abs(y) == 3 ? 2 : 3;
      for (int x = -end; x <= end; ++x) add(x, y);
    }
    if (cols.negative) add(-4, 0);
    if (cols.positive) add(4, 0);
    if (rows.negative) add(0, -4);
    if (rows.positive) add(0, 4);
    const int count = 45 + cols.negative + cols.positive + rows.negative + rows.positive;
    return ae::quantize({rgb[0] / count, rgb[1] / count, rgb[2] / count, float(src[offset + 3])});
  }

 public:
  PearlBlur(std::size_t w, std::size_t h) : image_(w, h), columns_(w), rows_(h) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double p = std::round(progress * 1e6) * 1e-6;
    const double fade = std::clamp((p - .35) / .3, 0., 1.);
    const float blend = fade * fade * (3 - 2 * fade);
    const double t = 2 * std::min(p, 1 - p);
    const float amount = t * t * (3 - 2 * t);
    const float threshold = 1 - .27f * amount;
    plan(columns_, 4, amount * 4);
    plan(rows_, image_.width * 4, amount * 4);
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t offset) {
      const auto apply = [&](Pixels image) {
        return defocus(image, columns_[int(x)], rows_[int(y)], threshold, offset);
      };
      if (blend == 0 || blend == 1) return apply(blend == 0 ? a : b);
      return mixColor(apply(a), apply(b), blend);
    });
  }
};

}  // namespace qcut::transitions
