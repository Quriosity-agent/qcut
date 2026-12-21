#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions {
class ArcLight {
  using Plane = std::vector<Color>;
  Plane first_, second_;

  // Every channel has a different support, but all three use the blue channel's tap spacing.
  static Plane kernel(float radius, int samples) {
    const float pitch = std::max(1.f, 1.4f * radius / samples);
    Plane coeff{{1, 1, 1}};
    Color norm{1, 1, 1};
    for (float d = 1; d <= radius * 1.4f; d += pitch) {
      const int j = static_cast<int>(d);
      const float fraction = std::nearbyint((d - j) * 256) / 256;
      coeff.resize(j + 2);
      for (int k = 0; k < 3; ++k) {
        const float support = radius * (1 + .2f * k);
        if (d > support) continue;
        const float z = d * 2.4f / support;
        const float weight = std::exp(-.5f * z * z);
        coeff[j][k] += weight * (1 - fraction);
        coeff[j + 1][k] += weight * fraction;
        norm[k] += 2 * weight;
      }
    }
    for (auto& c : coeff)
      for (int i = 0; i < 3; ++i) c[i] /= norm[i];
    return coeff;
  }

  static void spread(const Sampler& grid, const Plane& src, Plane& out, const Plane& coeff,
                     bool horizontal) {
    const int n = horizontal ? grid.width : grid.height;
    const auto stride = horizontal ? 1 : grid.width;
    // Reflections can repeat on a very short axis. Share the index map across scanlines.
    const int support = int(coeff.size()) - 1;
    std::vector<std::size_t> map(n + 2 * support);
    for (int k = -support; k < n + support; ++k) {
      const int t = (k % (2 * n) + 2 * n) % (2 * n);
      map[k + support] = (t < n ? t : 2 * n - 1 - t) * stride;
    }
    ae::parallelRows<4096>(grid, [&](std::size_t start, std::size_t end) {
      for (std::size_t y = start; y < end; ++y)
        for (std::size_t x = 0; x < grid.width; ++x) {
          const auto i = y * grid.width + x, pos = horizontal ? x : y;
          const auto* line = src.data() + (i - pos * stride);
          const auto* taps = map.data() + support + pos;
          auto sum = src[i];
          for (int c = 0; c < 3; ++c) sum[c] *= coeff[0][c];
          for (int k = 1; k <= support; ++k) {
            auto& l = line[taps[-k]];
            auto& r = line[taps[k]];
            for (int c = 0; c < 3; ++c) sum[c] += (l[c] + r[c]) * coeff[k][c];
          }
          // Each component goes through a high and low byte after each pass.
          for (int c = 0; c < 3; ++c) sum[c] = std::nearbyint(sum[c] * 255) / 255;
          out[i] = sum;
        }
    });
  }

 public:
  void screen(const Sampler& image, Pixels src, Output dst, float threshold, bool wide) {
    const auto width = std::min<std::size_t>(180, image.width);
    const Sampler grid(width, std::max<std::size_t>(1, width * image.height / image.width));
    first_.resize(grid.width * grid.height);
    second_.resize(first_.size());
    ae::parallelRows<4096>(grid, [&](std::size_t start, std::size_t end) {
      for (std::size_t y = start; y < end; ++y)
        for (std::size_t x = 0; x < grid.width; ++x) {
          auto c = ae::texture(image, src, {(x + .5f) / grid.width, (y + .5f) / grid.height});
          const float sum = c[0] + c[1] + c[2];
          float excess = 0;
          for (int k = 0; k < 3; ++k) excess += std::max(0.f, c[k] - 255 * threshold);
          for (int k = 0; k < 3; ++k)
            c[k] = std::nearbyint(c[k] * excess / std::max(1e-6f, sum) / (1 - threshold));
          first_[y * grid.width + x] = c;
        }
    });
    const auto weights = kernel(width * (wide ? .15f : .03f), wide ? 20 : 10);
    spread(grid, first_, second_, weights, true);
    spread(grid, second_, first_, weights, false);
    const Color tint = wide ? Color{252, 229, 205} : Color{252, 238, 223};
    const float gain = (wide ? 6.f : 3.f) / 65025;
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t i) {
      const auto coord = [](float t, float extent) {
        return std::clamp(std::nearbyint(t * 256) / 256 - .5f, 0.f, extent - 1);
      };
      const float u = coord(x * width / image.width, width);
      const float v = coord(y * grid.height / image.height, grid.height);
      const std::size_t x0 = u, x1 = std::min(x0 + 1, width - 1), y0 = v,
                        y1 = std::min(y0 + 1, grid.height - 1);
      auto row = [&](std::size_t j) {
        return mixColor(first_[j * width + x0], first_[j * width + x1], u - x0);
      };
      const auto lum = mixColor(row(y0), row(y1), v - y0);
      auto pixel = readColor(src, i);
      for (int k = 0; k < 3; ++k) pixel[k] += (255 - pixel[k]) * gain * lum[k] * tint[k];
      return pixel;
    });
  }
};
}  // namespace qcut::transitions
