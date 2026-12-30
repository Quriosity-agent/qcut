#pragma once

#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "rgba-sample.hpp"
#include "sampling-rgba8.hpp"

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

  // Approximate raster interpolation from the 32-pixel tile origin. One ULP
  // determines whether the two taps on the aperture boundary are included.
  static float varying(int i, int size) {
    const int tile = i / 32 * 32;
    const double exact = double(float(tile) / size) + (i - tile + .5) * double(1.f / size);
    const float uv = float(exact);
    return uv > exact ? std::nextafter(uv, 0.f) : uv;
  }

  // length() via reciprocal square root can differ from abs(d) by one ULP.
  static float length(float d) {
    const float square = d * d;
    return square > 0 ? square * float(1 / std::sqrt(double(square))) : 0;
  }

  static void plan(std::span<Axis> axis, int stride, float step) {
    const int size = int(axis.size());
    const float radius = step * 4;
    for (int i = 0; i < size; ++i) {
      auto& dst = axis[i];
      // Keep the normalized sample and fused operations. Rounding the UV to
      // pixel coordinates first changes which axial taps lie on the aperture.
      const float uv = varying(i, size);
      const auto include = [&](float move) {
        const float limit = std::fma(uv, float(size), move);
        const float diff = std::fma(uv, float(size), -limit);
        return length(diff) <= radius;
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

  static Color defocus(Pixels src, const Axis& cols, const Axis& rows,
                       float threshold, std::size_t offset) {
    rgba::Sample rgb{};
    const auto add = [&](int x, int y) {
      const auto& u = cols.taps[x + 4];
      const auto& v = rows.taps[y + 4];
      auto sample = rgba::bilinear(src, u.first, u.second, v.first, v.second,
                                   u.fraction, v.fraction);
#if defined(__clang__) && __clang_major__ >= 16
      sample = __builtin_elementwise_floor(sample * 16.f + .5f) / (16.f * 255);
#else
      for (int c = 0; c < 3; ++c) sample[c] = rgba8::filtered(sample[c]);
#endif
      const float gain = (sample[0] + sample[1] + sample[2]) / 3 > threshold ? 1 + threshold : 1;
      rgba::add(rgb, sample, gain);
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
    const auto store = [&](float sum) { return rgba8::toByte(std::min(1.f, sum / count)); };
    return {store(rgb[0]), store(rgb[1]), store(rgb[2]), float(src[offset + 3])};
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
      // Both sides are RGBA8 targets, and the mix is stored with the same rounding.
      const auto from = apply(a), to = apply(b);
      Color mixed;
      for (int c = 0; c < 4; ++c) {
        mixed[c] = rgba8::toByte(rgba8::mix(from[c] / 255, to[c] / 255, blend));
      }
      return mixed;
    });
  }
};

}  // namespace qcut::transitions
