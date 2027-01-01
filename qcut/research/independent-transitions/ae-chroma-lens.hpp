#pragma once

#include "ae-shimmer.hpp"

namespace qcut::transitions::ae {

inline void gradedTone(const Sampler& image, Pixels source, Output dst, float strength) {
  parallelPass(image, dst, [&](float, float, std::size_t i) {
    auto color = readColor(source, i);
    const float gray = .299f * color[0] + .587f * color[1] + .114f * color[2];
    for (int channel = 0; channel < 3; ++channel)
      color[channel] += strength * (gray - color[channel]);
    color[3] = 255;
    return color;
  });
}

inline void harmonicShake(const Sampler& image, Pixels source, Output dst, float amount,
                          double time) {
  const double freq = .1 + 7.9 * amount, phase = 3.14159265359 * freq * time;
  const float amp = 96.f * amount * std::min(image.width, image.height) / 1080;
  const float dx =
      amp * (.5 * std::cos(phase) + .32 * std::sin(1.5 * phase) + .18 * std::cos(2.5 * phase));
  const float dy =
      -amp * (.5 * std::sin(phase) + .32 * std::cos(1.5 * phase) + .18 * std::sin(2.5 * phase));
  parallelPass(image, dst, [&](float x, float y, std::size_t) {
    auto color = texture(image, source,
                         {mirror((x + dx) / image.width), mirror((y + dy) / image.height)});
    for (float& channel : color) channel = rgba8::toByte(rgba8::filtered(channel));
    return color;
  });
}

inline Shimmer::Field chromaField(const Sampler& image, Pixels source) {
  const float w = image.width, h = image.height;
  constexpr float scale = .25f;
  const int rw = std::max(1, int(w * scale)), rh = std::max(1, int(h * scale));
  Shimmer::Field lens(rw, rh);
  const Sampler plane(rw, rh);
  parallelRows<8192>(plane, [&](int begin, int end) {
    for (int j = begin; j < end; ++j)
      for (int i = 0; i < rw; ++i) {
        auto c = texture(image, source, {(i + .5f) / rw, (j + .5f) / rh});
        lens.values[j * rw + i] = .299f * c[0] + .587f * c[1] + .114f * c[2];
      }
  });
  Shimmer::Field temp(rw, rh);
  std::vector<float> taps;
  Shimmer::PackedResiduals residuals;
  for (int pass = 0; pass < 4; ++pass) {
    if (!(pass % 2)) {
      const float spacing = .15f * std::min(rw, rh) / 720 * (pass >= 2 ? 4 : 1);
      // The zero-offset pair gives the center twice the weight of each neighboring tap.
      taps = Shimmer::weights(spacing, 0, 95, 28.8f, 2, &residuals);
    }
    const int span = int(taps.size() / 2);
    parallelRows<8192>(plane, [&](int begin, int end) {
      for (int j = begin; j < end; ++j)
        for (int i = 0; i < rw; ++i) {
          float v = 0;
          const auto at = [&](int k) {
            const int o = pass % 2 ? (std::clamp(j + k, 0, rh - 1) * rw + i)
                                   : (j * rw + std::clamp(i + k, 0, rw - 1));
            return lens.values[o];
          };
          float left = at(-span);
          for (int k = -span; k <= span; ++k) {
            const float right = at(k + 1);
            v += left * taps[k + span];
            v += residuals[k + span][(int(right) - int(left)) & 15];
            left = right;
          }
          temp.values[j * rw + i] = v;
        }
    });
    lens.values.swap(temp.values);
  }
  return lens;
}

inline void chromaLens(const Sampler& image, Pixels source, Output dst, float amount) {
  const auto lens = chromaField(image, source);
  const float w = image.width, h = image.height;
  const float warp = std::sqrt(18.18f * amount), angle = -90.f * (1 - amount) * radians;
  const float step = std::min(w, h) * warp / 1080.f;
  const float a = std::cos(angle) * warp, b = std::sin(angle) * warp;
  parallelPass(image, dst, [&](float x, float y, std::size_t) {
    const float u = x / w, v = y / h;
    const float du = lens.sample(u + step / w, v) - lens.sample(u - step / w, v);
    const float dv = lens.sample(u, v + step / h) - lens.sample(u, v - step / h);
    const float dx = du * a - dv * b, dy = du * b + dv * a;
    Color c{};
    for (int i = 0; i < 8; ++i) {
      auto sample = texture(image, source,
                            {mirror(u + dx * (.5f + i / 16.f)), mirror(v + dy * (.5f + i / 16.f))});
      sample = rgba8::texel(sample);
      c[0] += sample[0] * std::clamp(2 - i * .5f, 0.f, 1.f);
      c[1] += sample[1] * std::clamp(2 - std::abs(4 - i) * .5f, 0.f, 1.f);
      c[2] += sample[2] * std::clamp(i * .5f - 2, 0.f, 1.f);
      c[3] += sample[3];
    }
    return Color{c[0] / 3.5f, c[1] / 6, c[2] / 2.5f, c[3] / 8};
  });
}
}  // namespace qcut::transitions::ae
