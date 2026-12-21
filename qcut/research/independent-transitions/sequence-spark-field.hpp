#pragma once
#include "lua-optics.hpp"

namespace qcut::transitions {
struct SparkField {
  static float linear(float sample) {
    static const auto table = [] {
      std::array<float, 4097> t{};
      for (int i = 0; i <= 4096; ++i) t[i] = std::pow(i / 4096.f, 2.4f);
      return t;
    }();
    return table[std::clamp(int(sample * (4096.f / 255) + .5f), 0, 4096)];
  }
  struct ActiveRows {
    struct Span {
      int left, right;
    };
    std::vector<Span> rows;
    void build(const Sampler& src, Pixels pixels, const Sampler& dst,
               float padX, float padY, bool append = false) {
      if (!append) rows.assign(dst.height, {int(dst.width), -1});
      const float dx = float(dst.width) / src.width, dy = float(dst.height) / src.height;
      for (std::size_t y = 0; y < src.height; ++y) {
        int left = int(src.width), right = -1;
        for (std::size_t x = 0; x < src.width; ++x) {
          const auto k = 4 * (y * src.width + x);
          if (!(pixels[k] | pixels[k + 1] | pixels[k + 2])) continue;
          left = std::min(left, int(x));
          right = int(x);
        }
        if (right < 0) continue;
        // The bilinear footprint can reach half a source pixel past its texel.
        const int x0 = std::floor((left - .5f) * dx - padX);
        const int x1 = std::ceil((right + 1.5f) * dx + padX);
        const int y0 = std::max(0, int(std::floor((y - .5f) * dy - padY)));
        const int y1 = std::min(int(dst.height) - 1, int(std::ceil((y + 1.5f) * dy + padY)));
        for (int j = y0; j <= y1; ++j) {
          rows[j].left = std::min(rows[j].left, x0);
          rows[j].right = std::max(rows[j].right, x1);
        }
      }
    }
    bool contains(float x, float y) const {
      const auto& r = rows[std::size_t(y)];
      return x >= r.left && x <= r.right;
    }
  };

  static float noise(float x, float y, float time) {
    const float u = std::floor(x), v = std::floor(y);
    x -= u;
    y -= v;
    auto dot = [&](int i, int j) {
      const auto g = LuaOptics::gradient(u + i, v + j, .3973f / .8031f, time);
      return g[0] * (x - i) + g[1] * (y - j);
    };
    auto q = [](float k) { return k * k * k * (10 + k * (6 * k - 15)); };
    return std::lerp(std::lerp(dot(0, 0), dot(1, 0), q(x)), std::lerp(dot(0, 1), dot(1, 1), q(x)), q(y));
  }
  static float gray(Color c) {
    return smoothStep(.5f, 1, (.299f * c[0] + .587f * c[1] + .114f * c[2]) / 255);
  }
  static float isolate(Color c, float threshold) {
    return std::clamp(5 * (.333f * (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]) / 65025 - threshold), 0.f,
                      1.f);
  }
};
}  // namespace qcut::transitions
