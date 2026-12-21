#pragma once

#include <numbers>
#include <vector>

#include "sampling.hpp"

namespace qcut::transitions {

class Shake {
  struct Pose {
    float x, y, angle, amplitude;
  };
  Sampler grid;

  // Recovered on an 800-square chart using edge centroids and the horizontal
  // and vertical responses of random stripes. The blur axis is unoriented,
  // so the angle must stay continuous across 90 degrees.
  static Pose pose(float phase) {
    constexpr Pose track[] = {{0, 0, 31, 0},
                              {-.059f, .078f, 31, 0},
                              {-.535f, .711f, 31, 0},
                              {-2.016f, 2.754f, 31, .075f},
                              {-5.257f, 7.629f, 31, .299f},
                              {-10.817f, 17.603f, 31, .763f},
                              {-17.433f, 37.012f, 41.31f, 1.575f},
                              {-14.239f, 70.909f, 50.06f, 3.032f},
                              {24.675f, 103.730f, 57.24f, 5.986f},
                              {90.385f, 71.386f, 63.08f, 11.002f},
                              {83.592f, -14.994f, 66.15f, 11.989f},
                              {-7.798f, -42.800f, 92.70f, 10.879f},
                              {-97.895f, -37.663f, 129.36f, 7.617f},
                              {-57.113f, -5.976f, 167, 4.040f},
                              {-13.976f, 13.801f, 167, 1.593f},
                              {10.750f, 12.499f, 167, .362f},
                              {-2.555f, 5.047f, 167, 0},
                              {-6.637f, -2.539f, 167, 0},
                              {-2.437f, -.301f, 167, 0},
                              {.5f, .5f, 167, 0}};
    const auto i =
        std::min(static_cast<std::size_t>(phase), std::size(track) - 2);
    const auto a = track[i], b = track[i + 1];
    const float t = phase - i;
    return {std::lerp(a.x, b.x, t), std::lerp(a.y, b.y, t),
            std::lerp(a.angle, b.angle, t),
            std::lerp(a.amplitude, b.amplitude, t)};
  }

  static float mirror(float value) {
    const float m = std::abs(std::remainder(value, 2.f));
    return m == 1.f ? 0.f : m;
  }

  void shift(Pixels src, Output out, Pose p) const {
    for (std::size_t y = 0; y < grid.height; ++y) {
      const float v = mirror((y + .5f) / grid.height - p.y / 800);
      for (std::size_t x = 0; x < grid.width; ++x) {
        const float u = mirror((x + .5f) / grid.width - p.x / 800);
        storeColor(out, 4 * (y * grid.width + x), grid.sample(src, u, v));
      }
    }
  }

  void blur(Pixels src, Output out, float dx, float dy) const {
    constexpr float distance[] = {1.40733f, 3.29422f, 5.35181f, 7.30294f};
    constexpr float weight[] = {.23331f, .13593f, .05138f, .012595f};
    for (std::size_t y = 0; y < grid.height; ++y) {
      const float v = (y + .5f) / grid.height;
      for (std::size_t x = 0; x < grid.width; ++x) {
        const float u = (x + .5f) / grid.width;
        const auto offset = 4 * (y * grid.width + x);
        Color sum = readColor(src, offset);
        for (float& c : sum) c *= .13357f;
        for (unsigned n = 0; n < 4; ++n) {
          const float du = distance[n] * dx, dv = distance[n] * dy;
          const auto left = grid.sample(src, u - du, v - dv);
          const auto right = grid.sample(src, u + du, v + dv);
          for (unsigned c = 0; c < 4; ++c)
            sum[c] += weight[n] * (left[c] + right[c]);
        }
        storeColor(out, offset, sum);
      }
    }
  }

 public:
  static bool supports(std::string_view preset) { return preset == "shake"; }
  Shake(std::size_t w, std::size_t h, std::string_view preset) : grid(w, h) {
    if (!supports(preset)) throw std::invalid_argument("Unknown shake preset");
  }
  void render(Pixels a, Pixels b, Output out, double progress) const {
    grid.validate(a, b, out, progress);
    const float t = timeProgress(progress);
    const float phase = t * 19;
    const auto src = phase < 8 ? a : b;
    if (t <= 0 || t >= 1) {
      std::copy(src.begin(), src.end(), out.begin());
      return;
    }
    const auto p = pose(phase);
    if (!p.amplitude) return shift(src, out, p);
    const float theta = p.angle * (std::numbers::pi_v<float> / 180);
    const float x = std::cos(theta) * grid.height,
                y = std::sin(theta) * grid.width;
    const float scale = p.amplitude * std::min(grid.width, grid.height) /
                        (800 * std::hypot(x, y));
    const float dx = -y * scale / grid.width, dy = x * scale / grid.height;
    // Quantize each pass at RGBA8 precision before sampling it again.
    std::vector<std::uint8_t> temp(out.size());
    shift(src, temp, p);
    blur(temp, out, dx, dy);
    blur(out, temp, dx / 2, dy / 2);
    blur(temp, out, dx / 4, dy / 4);
    blur(out, temp, dx / 8, dy / 8);
    blur(temp, out, x * scale / (80 * grid.width),
         y * scale / (80 * grid.height));
  }
};

}  // namespace qcut::transitions
