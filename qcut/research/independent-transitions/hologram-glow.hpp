#pragma once
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions {
class HologramGlow {
  using Plane = std::vector<Color>;
  Plane matte_, across_, light_;

  template <class Fn>
  static void fill(const Sampler& size, Plane& plane, Fn sample) {
    plane.resize(size.width * size.height);
    ae::parallelRows<4096>(size, [&](std::size_t first, std::size_t end) {
      for (std::size_t y = first; y < end; ++y) {
        for (std::size_t x = 0; x < size.width; ++x) {
          const auto i = y * size.width + x;
          plane[i] = sample(x + .5f, y + .5f, i);
        }
      }
    });
  }
  static int index(int pos, int n) { return std::clamp(pos, 0, n - 1); }
  struct Tap {
    int low;
    float t;
    Color weight;
  };
  static void scatter(const Sampler& size, const Plane& src, Plane& result, bool horizontal,
                      float radius) {
    const int n = horizontal ? size.width : size.height;
    const auto stride = horizontal ? 1 : size.width;
    std::vector<Tap> taps;
    const float support[3] = {radius, radius * 1.2f, radius * 1.4f};
    const float step = std::max(1.f, support[2] / 15);
    Color norm{1, 1, 1, 1};
    // The three channels share a pitch fixed by the largest support.
    for (float x = 1; x <= support[2]; x += step) {
      Tap t{int(x), std::nearbyint((x - int(x)) * 256) / 256, {}};
      for (int c = 0; c < 3; ++c)
        if (x <= support[c]) {
          const float z = x * 2.4f / support[c];
          t.weight[c] = std::exp(-.5f * z * z);
          norm[c] += 2 * t.weight[c];
        }
      taps.push_back(t);
    }

    fill(size, result, [&](float x, float y, std::size_t i) {
      auto sum = src[i];
      int pos = horizontal ? int(x) : int(y);
      const auto line = src.data() + (i - pos * stride);
      for (const auto& t : taps) {
        const auto& l = line[index(pos - t.low, n) * stride];
        const auto& r = line[index(pos + t.low, n) * stride];
        const auto& l2 = line[index(pos - t.low - 1, n) * stride];
        const auto& r2 = line[index(pos + t.low + 1, n) * stride];
        for (int c = 0; c < 3; ++c)
          sum[c] += ((l[c] + r[c]) * (1 - t.t) + (l2[c] + r2[c]) * t.t) * t.weight[c];
      }
      for (int c = 0; c < 3; ++c) sum[c] = std::round(sum[c] * 255 / norm[c]) / 255;
      return sum;
    });
  }

 public:
  void screen(const Sampler& image, Pixels src, Output dst, float cut, float radius, float gain,
              Color tint) {
    // The effect uses a 360-wide bloom plane, even on low-resolution previews.
    const Sampler grid(360, std::clamp<std::size_t>(360 * image.height / image.width, 1, 4096));
    fill(grid, matte_, [&](float x, float y, std::size_t) {
      auto c = ae::texture(image, src, {x / grid.width, y / grid.height});
      float excess = 0, sum = 0;
      const float alpha = std::max(0.f, (c[3] - 255 * cut) / (1 - cut));
      for (int j = 0; j < 3; ++j) {
        c[j] /= c[3] + .0255f;
        excess += std::max(0.f, c[j] - cut) / (1 - cut);
        sum += c[j];
      }
      for (int j = 0; j < 3; ++j)
        c[j] = std::nearbyint(c[j] * excess / std::max(.0001f, sum) * alpha);
      c[3] = std::nearbyint(alpha);
      return c;
    });
    scatter(grid, matte_, across_, true, 360 * radius);
    scatter(grid, across_, light_, false, 360 * radius);
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t i) {
      const float u = std::clamp(x * grid.width / image.width - .5f, 0.f, float(grid.width - 1));
      const float v = std::clamp(y * grid.height / image.height - .5f, 0.f, float(grid.height - 1));
      const std::size_t x0 = u, y0 = v, x1 = std::min(grid.width - 1, x0 + 1),
                        y1 = std::min(grid.height - 1, y0 + 1);
      auto pixel = readColor(src, i);
      for (int j = 0; j < 3; ++j) {
        const auto row = [&](std::size_t r) {
          return std::lerp(light_[r * grid.width + x0][j], light_[r * grid.width + x1][j], u - x0);
        };
        const float boost =
            std::min(1.f, std::lerp(row(y0), row(y1), v - y0) * gain * tint[j] / 255.0255f);
        pixel[j] += (pixel[3] - pixel[j]) * boost;
      }
      return pixel;
    });
  }
};
}  // namespace qcut::transitions
