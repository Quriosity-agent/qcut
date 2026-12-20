#pragma once

#include "sampling.hpp"
#include "smoke-animation.hpp"
#include <vector>

namespace qcut::transitions {

#ifdef QCUT_METAL_SMOKE
bool renderSmokeMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                      const SmokeParameters& parameters);
#endif

class Smoke {
  Sampler image_;
  SmokeAnimation animation_;
  std::vector<std::uint8_t> radial_, wave_, foreground_, background_;

  static bool opaque(Pixels image) {
    for (std::size_t i = 3; i < image.size(); i += 4) {
      if (image[i] != 255) return false;
    }
    return true;
  }

  // The bridge first draws A over A, then B on that same RGBA8 target.
  // Each input is drawn over the resulting backing before the effect runs.
  void prepareLayers(Pixels& a, Pixels& b) {
    if (opaque(a) && opaque(b)) return;
    foreground_.resize(a.size());
    background_.resize(b.size());
    for (std::size_t i = 0; i < a.size(); i += 4) {
      const auto over = [](int front, int back, int alpha) {
        return std::min(255, front + (back * (255 - alpha) + 127) / 255);
      };
      for (unsigned k = 0; k < 4; ++k) {
        const int x = a[i + k], y = b[i + k];
        const int backing = over(y, over(x, x, a[i + 3]), b[i + 3]);
        foreground_[i + k] = over(x, backing, a[i + 3]);
        background_[i + k] = over(y, backing, b[i + 3]);
      }
    }
    a = foreground_;
    b = background_;
  }

  static float fraction(float x) { return x - std::floor(x); }

  static float jitter(float u, float v) {
    const float x = fraction(13.517f * u);
    const float y = fraction(13.517f * v);
    const float bias = x * (y + 22.541f) + y * (x + 22.541f);
    return fraction(((x + bias) + (y + bias)) * (y + bias)) - 0.5f;
  }

  static void accumulate(Color& sum, Color sample) {
    for (unsigned c = 0; c < 4; ++c) sum[c] += sample[c];
  }

  Color blur(Pixels a, float u, float v, float intensity) const {
    // The radial center is at the bottom of a top-down frame.
    const float dx = (u - 0.5f) * intensity, dy = (1 - v) * intensity;
    const float distance = std::sqrt(dx * dx + dy * dy);
    const float taps = std::min(128.f, 5 + 160 * (0.1f + 0.9f * distance));
    const float offset = jitter(u, 1 - v);
    Color total = image_.sample(a, u, v);
    for (int i = 1; i <= taps; ++i) {
      const float step = (i - offset) / taps;
      accumulate(total, image_.sample(a, u - dx * step, v + dy * step));
    }
    for (float& channel : total) channel /= 1 + std::floor(taps);
    return total;
  }

  Color warp(float x, float y, float amplitude) const {
    const float width = image_.width, height = image_.height;
    // The scene enables the high-quality nine-tap pattern. A tap beyond
    // an edge contributes transparent black and still counts in the mean.
    static constexpr float offsets[][2] = {
        {0, 0}, {0.32f, 0.24f}, {-0.24f, 0.32f}, {-0.32f, -0.24f}, {0.24f, -0.32f},
        {0.39f, 0.52f}, {-0.52f, 0.39f}, {-0.39f, -0.52f}, {0.52f, -0.39f}};
    Color total{};
    for (const auto& tap : offsets) {
      const float px = x + tap[0], py = y + tap[1];
      const float edge = std::min({px, py, width - px, height - py});
      if (edge < 0) continue;
      const float strength = std::min(amplitude, edge / 1.2f);
      const float row = py - strength * std::sin(6.283185307f * fraction(px / 450));
      accumulate(total, image_.sample(radial_, px / width, row / height));
    }
    for (float& channel : total) channel /= 9;
    return total;
  }

  template<class Pixel>
  void pass(Output out, Pixel pixel) const {
    for (std::size_t y = 0; y < image_.height; ++y) {
      for (std::size_t x = 0; x < image_.width; ++x) {
        const auto i = (y * image_.width + x) * 4;
        storeColor(out, i, pixel(x + 0.5f, y + 0.5f, i));
      }
    }
  }

 public:
  Smoke(std::size_t width, std::size_t height) : image_(width, height) {}

  static bool supports(std::string_view id) { return id == "smoke"; }

  void render(Pixels a, Pixels b, Output out, double progress) {
    image_.validate(a, b, out, progress);
    if (progress == 0 || progress == 1) {
      const auto source = progress == 0 ? a : b;
      std::copy(source.begin(), source.end(), out.begin());
      return;
    }
    const auto p = animation_.sample(progress);
    prepareLayers(a, b);
#ifdef QCUT_METAL_SMOKE
    if (renderSmokeMetal(image_, a, b, out, p)) return;
#endif
    radial_.resize(out.size());
    wave_.resize(out.size());
    pass(radial_, [&](float x, float y, std::size_t) {
      return blur(a, x / image_.width, y / image_.height, p.zoomBlur);
    });
    pass(wave_, [&](float x, float y, std::size_t) { return warp(x, y, p.wavePixels); });
    pass(out, [&](float x, float y, std::size_t i) {
      const float u = 0.5f + (x / image_.width - 0.5f) / p.scale;
      const float v = 0.5f + (y / image_.height - p.positionY) / p.scale;
      if (u < 0 || v < 0 || u > 1 || v > 1) return readColor(b, i);
      Color layer = image_.sample(wave_, u, v);
      Color base = readColor(b, i);
      // The normal blend unpremultiplies with an alpha floor of 1e-5.
      const float alpha = layer[3] * p.opacity;
      for (unsigned c = 0; c < 3; ++c) {
        if (alpha < 0.00255f) layer[c] *= alpha / 0.00255f;
        if (base[3] == 0) base[c] = 0;
      }
      const float remaining = 1 - alpha / 255;
      for (unsigned c = 0; c < 4; ++c) layer[c] = layer[c] * p.opacity + base[c] * remaining;
      return layer;
    });
    if (p.exposure > 0) {
      const float gain = std::exp2(p.exposure / 2.2f);
      for (std::size_t i = 0; i < out.size(); i += 4) {
        Color color = readColor(out, i);
        for (unsigned c = 0; c < 3; ++c) color[c] *= gain;
        storeColor(out, i, color);
      }
    }
  }
};

}  // namespace qcut::transitions
