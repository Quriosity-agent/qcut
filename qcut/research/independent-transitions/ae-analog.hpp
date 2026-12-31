#pragma once

#include "ae-animated-value.hpp"
#include "ae-layers.hpp"
#include "ae-raster.hpp"
#include "ae-transform.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::ae {

struct AnalogSignal {
  AnimatedValue hueNoise;
  AnimatedValue strength, dispersion, quality, sharpening;
  std::vector<std::uint8_t> edge, work;

  void read(MediaArchive& archive) {
    strength.read(archive, 0, 1);
    dispersion.read(archive, 0, 2);
    quality.read(archive, 0, 1);
    sharpening.read(archive, 0, .1);
  }

  // The fringe and dispersion passes amplify subpixel precision differences.
  static Color sample(const Sampler& image, Pixels src, float x, float y) {
    return rgba8::sampleBytesXY(image, src, x, y);
  }

  static float luma(const Color& c) { return .299f * c[0] + .587f * c[1] + .114f * c[2]; }

  static Color yuv(const Color& c) {
    const float y = luma(c);
    return {y, (c[2] - y) * .565f, (c[0] - y) * .713f, c[3]};
  }

  static Color rgb(const Color& c) {
    return {c[0] + 1.403f * c[2], c[0] - .344f * c[1] - .714f * c[2], c[0] + 1.77f * c[1], c[3]};
  }

  static Color clampToAlpha(Color c) {
    for (int i = 0; i < 3; ++i) c[i] = std::clamp(c[i], 0.f, std::max(0.f, c[3]));
    return c;
  }

  static float pitch(const Sampler& a) { return std::min(a.width, a.height) / 720.f; }

  static Color pregrade(const Sampler& image, Pixels src, float x, float y, float quality) {
    auto pixel = sample(image, src, x, y);
    auto acc = pixel;
    Color far{};
    for (int i = 1; i <= 8; i++) {
      far = sample(image, src, x - pitch(image) * i, y);
      for (int c = 0; c < 4; c++) acc[c] += far[c];
    }
    for (int c = 0; c < 4; c++)
      acc[c] = std::clamp(pixel[c] + .6f * (pixel[c] - acc[c] / 9), 0.f, 255.f);
    auto color = mixColor(yuv(acc), yuv(far), .6f);
    color[0] = luma(acc);
    color[3] = acc[3];
    return mixColor(pixel, clampToAlpha(rgb(color)), quality);
  }

  static float jitter(float u, float v) {
    auto frac = [](float x) { return x - std::floor(x); };
    const float x = frac(u * 1324.518f), y = frac(v * 1324.518f);
    const float phase = std::fma(y, x + 22.541f, x * (y + 22.541f));
    const float a = x + phase, b = y + phase;
    return frac((a + b) * b);
  }

  static void tintRows(const Sampler& image, Output src, float amount) {
    // The seed is evaluated on the interpolated UVs of the half-resolution quad.
    RasterGrid grid(image);
    std::vector<Color> tint(image.height);
    for (std::size_t row = 0; row < image.height; row++) {
      const float v = grid.rows[row][0];
      if (jitter(amount, v) * .99f + .001f >= amount) continue;
      const float hue = jitter(amount + 17, v) * .99f + .001f;
      for (int k = 0; k < 3; k++) {
        float t = hue + (3 - k) / 3.f;
        tint[row][k] = std::clamp(std::abs((t - std::floor(t)) * 6 - 3) - 1, 0.f, 1.f);
      }
      tint[row][3] = 1;
    }
    parallelPass(image, src, [&](float, float y, std::size_t i) {
      auto c = readColor(src, i);
      const auto& hue = tint[std::size_t(y)];
      if (hue[3] == 0) return c;
      float lo = std::min({c[0], c[1], c[2]});
      float hi = std::max({c[0], c[1], c[2]});
      // HSL lightness is unchanged, only the chroma and hue rotate.
      const float center = (lo + hi) / 2;
      const float chroma = (hi - lo) * (1 - amount / 3);
      for (int k = 0; k < 3; k++) c[k] = std::lerp(c[k], center + chroma * (hue[k] - .5f), amount);
      return c;
    });
  }

  void fringes(const Sampler& image, Pixels src, Output dst, float gain, float sharpen) {
    const float step = pitch(image);
    // Pack edge weight and position across two channels each before smoothing.
    if (gain < 1) {
      RasterGrid grid(image);
      parallelPass(image, edge, [&](float x, float y, std::size_t) {
        auto previous = rgba8::sampleXY(image, src, x + 11 * step, y);
        float peak = 0, shift = 0;
        for (int i = -10; i <= 30; i += 2) {
          const auto next = rgba8::sampleXY(image, src, x - (i + 1) * step, y);
          // Taking the RGB difference before luma preserves the winning edge on near-ties.
          const float rg = std::fma(next[0] - previous[0], .299f, (next[1] - previous[1]) * .587f);
          const float delta = std::abs(std::fma(next[2] - previous[2], .114f, rg));
          if (delta >= peak) {
            peak = delta;
            shift = i;
          }
          previous = next;
        }
        const float fade = 1 - std::abs(shift) / (shift < 0 ? 10 : 30);
        const float v = grid.rows[std::size_t(y)][0];
        const float weight = std::pow(std::min(.4f, peak) * fade, 1.2f + jitter(v, v) * gain);
        const float u = std::clamp((x - shift * step) / image.width, 0.f, 1.f);
        const float a = weight * 255, b = u * 255;
        return Color{std::floor(a), 255 * (a - std::floor(a)), std::floor(b),
                     255 * (b - std::floor(b))};
      });
    }
    parallelPass(image, dst, [&](float x, float y, std::size_t i) {
      auto base = readColor(src, i);
      if (sharpen > 0) {
        auto avg = base;
        for (int t = 1; t <= 5; t++) {
          auto z = sample(image, src, x - step * t, y);
          for (int c = 0; c < 4; c++) avg[c] += z[c];
        }
        for (auto& v : avg) v /= 6;
        const auto a = yuv(base), b = yuv(avg);
        auto c = mixColor(a, b, std::min(1.f, 5 * sharpen));
        c[0] = a[0] + (a[0] - b[0]) * sharpen * 40;
        c[3] = avg[3];
        base = rgb(c);
      }
      if (gain >= 1) return base;
      Color codes{};
      for (int k = -3; k <= 3; k++) {
        auto a = sample(image, edge, x + k * step, y);
        for (int c = 0; c < 4; c++) codes[c] += a[c];
        if (k && std::abs(k) <= 2) {
          auto b = sample(image, edge, x, y + k * step);
          for (int c = 0; c < 4; c++) codes[c] += b[c];
        }
      }
      const float mix = std::min(1.f, (codes[0] + codes[1] / 255) * 2 / (11 * 255)) * (1 - gain);
      const float hue = (codes[2] + codes[3] / 255) * 40.27f / (11 * 255);
      for (int c = 0; c < 3; c++) {
        const float t = hue + (3 - c) / 3.f;
        const float value = 204 * std::clamp(std::abs((t - std::floor(t)) * 6 - 3) - 1, 0.f, 1.f);
        base[c] = std::lerp(base[c], value, mix);
      }
      return base;
    });
  }

  static void box(const Sampler& image, Pixels src, Output dst, bool vertical) {
    // Accumulate in normalized units and texture order. Increasing V points up.
    const float step = vertical ? -pitch(image) : pitch(image);
    parallelPass(image, dst, [&](float x, float y, std::size_t i) {
      auto total = readColor(src, i);
      for (auto& v : total) v /= 255;
      for (int k = 1; k <= 3; k++)
        for (int dir : {1, -1}) {
          const float d = k * dir * step;
          const auto tap = rgba8::sampleXY(image, src, x + (vertical ? 0 : d), y + (vertical ? d : 0));
          for (int c = 0; c < 4; c++) total[c] += tap[c];
        }
      for (auto& v : total) v = rgba8::toByte(v * (1.f / 7));
      return total;
    });
  }

  void run(const Sampler& image, Output pixels, double time) {
    edge.resize(pixels.size());
    work.resize(pixels.size());
    fringes(image, pixels, work, strength.at(time), sharpening.at(time));
    const float tint = hueNoise.at(time);
    if (tint > 0) tintRows(image, work, tint);
    const float value = dispersion.at(time);
    if (value == 0) {
      parallelPass(image, pixels,
                   [&](float, float, std::size_t i) { return clampToAlpha(readColor(work, i)); });
      return;
    }
    box(image, work, pixels, false);
    box(image, pixels, edge, true);
    const float step = value * 2 * pitch(image);
    const float gap = std::min(2 * pitch(image), step);
    parallelPass(image, pixels, [&](float x, float y, std::size_t) {
      Color out{};
      const auto accumulate = [&](float u, int tap, int shift) {
        auto source = sample(image, work, u, y);
        auto blur = sample(image, edge, u, y);
        const auto add = [&](int channel, int weight) {
          out[channel] +=
              weight * (source[channel] + (source[channel] - blur[channel]) * value * 10);
        };
        // Until the red/blue offset saturates, adjacent taps share both lookups.
        if (step == gap) {
          if (tap >= 1) add(0, 11 - tap);
          if (tap >= 0 && tap < 10) {
            add(1, 10 - tap);
            add(3, 10 - tap);
          }
          if (tap < 9) add(2, 9 - tap);
        } else {
          add(1 - shift, 10 - tap);
          if (!shift) add(3, 10 - tap);
        }
      };
      if (step == gap) {
        for (int k = -1; k <= 10; k++) accumulate(x + k * step, k, 0);
      } else {
        for (int k = 0; k < 10; k++)
          for (int shift : {-1, 0, 1}) accumulate(x + k * step + shift * gap, k, shift);
      }
      for (auto& c : out) c /= 55;
      return clampToAlpha(out);
    });
  }
};

}  // namespace qcut::transitions::ae
