#pragma once

#include "sampling.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <numbers>
#include <stdexcept>
#include <string_view>
#include <vector>

namespace qcut::transitions {

class BlendBlur {
 public:
  BlendBlur(std::size_t width, std::size_t height, std::string_view preset)
      : image_(width, height), kind_(lookup(preset)) {
    if (kind_ == Kind::invalid) throw std::invalid_argument("Unknown blur preset");
  }

  static bool supports(std::string_view preset) {
    return lookup(preset) != Kind::invalid;
  }

  void render(Pixels a, Pixels b, Output out, double progress) const {
    image_.validate(a, b, out, progress);
    if (progress == 0 || progress == 1) {
      const auto src = progress == 0 ? a : b;
      std::copy(src.begin(), src.end(), out.begin());
      return;
    }
    const float t = timeProgress(progress);
    std::vector<std::uint8_t> work(out.size());
    if (kind_ == Kind::bloom) {
      bloom(t < 0.5f ? a : b, out, work, 2 * std::min(t, 1 - t));
      return;
    }
    if (kind_ == Kind::spin) {
      const float step = spinAngle(2 * std::min(t, 1 - t));
      rotate(t < 0.5f ? a : b, work, step);
      rotate(work, out, step / 2);
      rotate(out, work, step / 4);
      rotate(work, out, step / 8);
      return;
    }
    if (kind_ != Kind::blur) {
      bokeh(a, b, out, work, t);
      return;
    }
    combine(a, b, out, smoothStep(0.5f, 0.9f, t));
    const float step = 6.45f * std::sin(std::numbers::pi_v<float> * t) * t;
    constexpr std::array<float, 5> weights = {84, 72, 45, 20, 6};
    // The vertical sampler reflects, while the horizontal one clamps.
    for (int i = 0; i < 3; ++i) {
      line(out, work, 0, step, weights, 370, image_, image_, true);
      line(work, out, step, 0, weights, 370, image_, image_);
    }
  }

 private:
  enum class Kind { bloom, blur, square, highlight, bar, spin, invalid };

  static Kind lookup(std::string_view name) {
    constexpr std::array<std::string_view, static_cast<std::size_t>(Kind::invalid)> names{
        "bloom", "blur", "square-blur", "highlight-blur", "bar-blur", "spin-focus"};
    return static_cast<Kind>(std::find(names.begin(), names.end(), name) - names.begin());
  }

  static constexpr std::array<float, 9> softWeights{20, 19, 17, 15, 13, 11, 8, 5, 2};

  void bloom(Pixels src, Output out, Output work, float phase) const {
    const float threshold = std::max(0.2f, std::cos(phase * std::numbers::pi_v<float> / 2));
    for (std::size_t pos = 0; pos < out.size(); pos += 4) {
      auto color = readColor(src, pos);
      for (auto& value : color) {
        value = 255 * smoothStep(threshold - 0.15f, threshold, value / 255);
      }
      storeColor(out, pos, color);
    }
    for (int i = 0; i < 2; ++i) {
      line(out, work, 2.5f, 0, softWeights, 200, image_, image_);
      line(work, out, 0, 2.5f, softWeights, 200, image_, image_);
    }
    for (std::size_t pos = 0; pos < out.size(); pos += 4) {
      auto color = readColor(src, pos);
      add(color, readColor(out, pos), phase * 5);
      storeColor(out, pos, color);
    }
  }

  static void combine(Pixels a, Pixels b, Output out, float t) {
    for (std::size_t pos = 0; pos < out.size(); pos += 4) {
      auto color = mixColor(readColor(a, pos), readColor(b, pos), t);
      color[3] = 255;
      storeColor(out, pos, color);
    }
  }

  template <typename F>
  void write(Output out, const Sampler& target, F sample) const {
    for (std::size_t y = 0; y < target.height; ++y) {
      for (std::size_t x = 0; x < target.width; ++x) {
        const auto offset = 4 * (y * target.width + x);
        storeColor(out, offset, sample((x + 0.5f) * image_.width / target.width,
                                       (y + 0.5f) * image_.height / target.height));
      }
    }
  }

  static void add(Color& sum, const Color& value, float weight) {
    for (int k = 0; k < 4; ++k) sum[k] += value[k] * weight;
  }

  static float mirror(float x) {
    return 1 - std::abs(1 - std::abs(std::fmod(x, 2.f)));
  }

  template <std::size_t N>
  void line(Pixels input, Output out, float dx, float dy,
            const std::array<float, N>& weights, float total,
            const Sampler& source, const Sampler& target, bool reflectY = false) const {
    write(out, target, [&](float x, float y) {
      Color sum{};
      for (int k = 1 - int(N); k < int(N); ++k) {
        const float v = (y + dy * k) / image_.height;
        const auto tap = source.sample(input, (x + dx * k) / image_.width,
                                       reflectY ? mirror(v) : v);
        add(sum, tap, weights[std::abs(k)] / total);
      }
      return sum;
    });
  }

  // Cubic timing curve with an eight-step inverse on the horizontal axis.
  static float spinAngle(float phase) {
    double low = 0;
    double high = 1;
    for (int i = 0; i < 8; ++i) {
      const double x = (low + high) / 2;
      const double t = x * (1 + x * (0.5 - 0.5 * x));
      if (t <= phase) low = x;
      else high = x;
    }
    const double x = phase == 1 ? 1 : (low + high) / 2;
    return x * x * (2.5 - 1.5 * x) * 3.375 * std::numbers::pi / 180;
  }

  void rotate(Pixels input, Output out, float angle) const {
    std::array<float, 9> cosine{}, sine{}, gaussian{};
    float total = 0;
    for (int i = 0; i < 9; ++i) {
      const int k = i - 4;
      cosine[i] = std::cos(angle * k);
      sine[i] = std::sin(angle * k);
      gaussian[i] = std::exp(-k * k / 18.f);
      total += gaussian[i];
    }
    const float w = image_.width;
    const float h = image_.height;
    write(out, image_, [&](float x, float y) {
      Color sum{};
      const float dx = x - 0.5f * w;
      const float dy = y - 0.5f * h;
      for (int i = 0; i < 9; ++i) {
        const float u = 0.5f + (cosine[i] * dx - sine[i] * dy) / w;
        const float v = 0.5f + (sine[i] * dx + cosine[i] * dy) / h;
        add(sum, image_.sample(input, u, v), gaussian[i] / total);
      }
      return sum;
    });
  }

  struct Offset {
    float x;
    float y;
  };

  template <std::size_t N>
  void glow(Pixels input, Output out, const std::array<Offset, N>& taps,
            float brightness, bool bounded,
            const Sampler& source, const Sampler& target) const {
    write(out, target, [&](float x, float y) {
      Color peak{};
      Color sum{};
      for (const auto& tap : taps) {
        Color color = source.sample(input, (x + tap.x) / image_.width,
                                     (y + tap.y) / image_.height);
        for (int c = 0; c < 4; ++c) {
          sum[c] += color[c];
          peak[c] = std::max(peak[c], color[c]);
        }
      }
      for (int c = 0; c < 4; ++c) {
        sum[c] /= N;
        float strength = sum[c] * brightness / 255;
        if (bounded) strength = std::min(1.f, strength);
        sum[c] += (peak[c] - sum[c]) * strength;
      }
      return sum;
    });
  }

  static std::array<Offset, 20> axis(float x, float y) {
    std::array<Offset, 20> points{};
    for (int k = -10; k < 10; ++k) points[k + 10] = {x * k, y * k};
    return points;
  }

  Sampler scaled(double factor) const {
    return Sampler(std::max(1, int(image_.width * factor)),
                   std::max(1, int(image_.height * factor)));
  }

  void bokeh(Pixels a, Pixels b, Output out, Output work, float t) const {
    const float p = std::max(0.f, t < 0.5f ? (t - 0.001f) / 0.499f :
                                             (0.9999f - t) / 0.4999f);
    const Sampler mid = scaled(0.7);
    if (kind_ == Kind::highlight) {
      const Sampler low = scaled(0.49);
      combine(a, b, work, std::clamp((t - 0.375f) * 4, 0.f, 1.f));
      std::array<Offset, 11> points{};
      for (int i = 0; i < 10; ++i) {
        float angle = i * std::numbers::pi_v<float> / 5;
        points[i] = {3 * p * std::cos(angle), 3 * p * std::sin(angle)};
      }
      glow(work, out, points, 2.2f, true, image_, mid);
      glow(out, work, points, 2.2f, true, mid, low);
      glow(work, out, points, 2.2f, true, low, image_);
      return;
    }
    const bool bar = kind_ == Kind::bar;
    const auto& initial = bar ? mid : image_;
    const float alpha = std::clamp((t - 0.4f) * 5, 0.f, 1.f);
    write(out, initial, [&](float x, float y) {
      const float u = x / image_.width;
      const float v = y / image_.height;
      return mixColor(image_.sample(a, u, v), image_.sample(b, u, v), alpha);
    });
    line(out, work, 0, 0.625f * p, softWeights, 200, initial, mid);
    line(work, out, 0.625f * p, 0, softWeights, 200, mid, mid);
    const float angle = t * std::numbers::pi_v<float> / 2;
    const float dx = p * std::cos(angle);
    const float dy = p * std::sin(angle);
    const float x = bar ? 3.f : 2.5f;
    const float y = bar ? 0.8f : 2.5f;
    glow(out, work, axis(dx * x, dy * x), p * 2, bar, mid, mid);
    glow(work, out, axis(dy * y, (bar ? dx : -dx) * y), p * 2, bar, mid, image_);
  }

  Sampler image_;
  Kind kind_;
};

}  // namespace qcut::transitions
