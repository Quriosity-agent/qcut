#pragma once

#include "sampling.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <stdexcept>
#include <string_view>
#include <vector>

namespace qcut::transitions {

class TileSplit {
 public:
  TileSplit(std::size_t width, std::size_t height, std::string_view preset)
      : full_(width, height),
        half_(std::max<std::size_t>(1, width / 2), std::max<std::size_t>(1, height / 2)),
        portrait_(width < height),
        extent_(50 * std::hypot(float(width), float(height)) / std::hypot(1280.f, 720.f)) {
    if (!supports(preset)) throw std::invalid_argument("Unknown split preset");
  }
  static bool supports(std::string_view preset) {
    return preset == "tile-split";
  }
  void render(Pixels a, Pixels b, Output out, double progress) const {
    full_.validate(a, b, out, progress);
    if (progress == 0 || progress == 1) {
      const auto src = progress == 0 ? a : b;
      std::copy(src.begin(), src.end(), out.begin());
      return;
    }
    const float t = timeProgress(progress);
    const auto bytes = half_.width * half_.height * 4;
    std::vector<std::uint8_t> tmp(bytes), first(bytes), second(bytes);
    if (t < 0.7f) panels(a, first, out, tmp, ease(2 * t));
    if (t > 0.3f) panels(b, second, out, tmp, -ease(2 * (1 - t)));
    const float boundary = 1.6f * smoothStep(0.3f, 0.7f, t) - 0.3f;
    write(half_, tmp, [&](std::size_t pos, float u, float v) {
      const float s = smoothStep(boundary - 0.3f, boundary + 0.3f, portrait_ ? v : u);
      return mixColor(readColor(second, pos), readColor(first, pos), s);
    });
    const float pulse = std::max(0.f, 1 - std::abs(10 * t - 5));
    motion(tmp, out, first, half_, full_, {}, {1, 0}, extent_ * pulse * pulse);
  }

 private:
  struct Vector {
    float x;
    float y;
  };

  // The easing track is piecewise linear between twenty uniformly spaced
  // samples along a cubic, including its nonuniform horizontal component.
  static float ease(float t) {
    if (t >= 1) return 1;
    Vector prev{};
    for (int i = 1; i <= 20; ++i) {
      const float p = i * 0.05f;
      const float q = 1 - p;
      auto curve = [&](float a, float b) {
        return p * (p * p + 3 * q * (q * a + p * b));
      };
      Vector next{curve(0.82f, 0.85f), curve(0.01f, 0.79f)};
      if (t <= next.x) {
        return prev.y + (next.y - prev.y) * ((t - prev.x) / (next.x - prev.x));
      }
      prev = next;
    }
    return 1;
  }

  static float mirror(float value) {
    const float x = std::abs(value) < 2 ? std::abs(value) : std::abs(std::fmod(value, 2.f));
    return x == 1 ? 0 : std::min(x, 2 - x);
  }

  template <typename F>
  static void write(const Sampler& target, Output out, F sample) {
    for (std::size_t y = 0; y < target.height; ++y) {
      // Panel boundaries and motion offsets share a bottom-left origin.
      const float v = 1 - (y + 0.5f) / target.height;
      for (std::size_t x = 0; x < target.width; ++x) {
        const float u = (x + 0.5f) / target.width;
        const auto pos = 4 * (y * target.width + x);
        storeColor(out, pos, sample(pos, u, v));
      }
    }
  }

  void motion(Pixels input, Output out, Output tmp, const Sampler& source,
              const Sampler& dest, Vector shift, Vector dir, float extent) const {
    if (portrait_) {
      std::swap(dir.x, dir.y);
      std::swap(shift.x, shift.y);
      shift.x *= float(full_.height) / full_.width;
      shift.y *= float(full_.width) / full_.height;
    }
    dir.x /= full_.width;
    dir.y /= full_.height;
    for (int pass = 0; pass < 4; ++pass) {
      const auto& from = pass == 0 ? source : half_;
      const auto& to = pass == 3 ? dest : half_;
      auto target = pass % 2 ? out : tmp;
      write(to, target, [&](std::size_t, float u, float v) {
        constexpr std::array<float, 5> distances{0, 1.407333f, 3.294215f, 5.351806f, 7.302940f};
        constexpr std::array<float, 5> weights{0.133571f, 0.233308f, 0.135928f, 0.051383f, 0.012595f};
        Color color{};
        for (int k = -4; k <= 4; ++k) {
          const float amount = distances[std::abs(k)] * (k < 0 ? -extent : extent);
          const float x = mirror(u + shift.x + amount * dir.x);
          const float y = mirror(v + shift.y + amount * dir.y);
          const auto tap = from.sample(input, x, 1 - y);
          for (int c = 0; c < 4; ++c) color[c] += tap[c] * weights[std::abs(k)];
        }
        return color;
      });
      input = target;
      extent *= 0.5f;
    }
  }

  void panels(Pixels input, Output out, Output alternate, Output tmp, float phase) const {
    const float extent = extent_ * std::abs(phase);
    const float shift = 0.3f * phase;
    const float length = std::hypot(1.f, 0.4f);
    motion(input, out, tmp, full_, half_, {-shift, 0.12f * phase},
           {1 / length, -0.4f / length}, extent);
    motion(input, alternate, tmp, full_, half_, {-shift, 0}, {1, 0}, extent);
    write(half_, out, [&](std::size_t pos, float u, float v) {
      const float axis = portrait_ ? v : u;
      const float side = portrait_ ? u : v;
      const bool even = (axis <= 0.25f + shift) ||
                        (axis >= 0.5f + shift && axis <= 0.75f + shift);
      return readColor(even == (side <= 0.5f) ? out : alternate, pos);
    });
  }

  Sampler full_;
  Sampler half_;
  bool portrait_;
  float extent_;
};

}  // namespace qcut::transitions
