#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

struct Turbulence {
  float amount, evolution, pitch, quality;
  bool reflect;

  using Pair = std::array<float, 2>;

  static float fraction(float x) { return x - std::floor(x); }

  static Pair gradient(float i, float j, float variant, float time) {
    // Rounding the hash's dot product differently changes the entire gradient.
    const auto hash = [=](float frequency, float salt) {
      const float x = fraction(frequency * i), y = fraction(frequency * j);
      const float bias = std::fma(y, x + salt, x * (y + salt));
      return Pair{x + bias, y + bias};
    };
    const auto seed = hash(1324.518f, 22.541f);
    const float phase = fraction((seed[0] + seed[1]) * seed[1]);
    const auto noise = [&](float tick, int axis) {
      const auto g = hash(34.532f + tick * 2 + variant * .8031f, 15.434f);
      return fraction(std::fma(g[0] + g[1] + .523f, g[axis], phase));
    };
    const float angle = time * .25f + phase, length = time * 2 + phase;
    const float a = std::floor(angle), b = std::floor(length);
    const float theta = std::lerp(noise(a, 0), 1 + noise(a + 1, 0), angle - a) * 6.28318f;
    const float r = .75f + .25f * std::lerp(noise(b, 1), noise(b + 1, 1), length - b);
    return {r * std::cos(theta), r * std::sin(theta)};
  }

  void displacement(const Sampler& plane, Output out) const {
    const float shorter = std::min(plane.width, plane.height);
    const float nx = 7.2f * plane.width / shorter, ny = 7.2f * plane.height / shorter;
    const int bx = int(std::floor(-nx * 10)), by = int(std::floor(-ny * 10));
    const int w = int(nx / pitch) + 4, h = int(ny / pitch) + 4;
    std::vector<std::array<Pair, 2>> field(w * h);
    for (int j = 0; j < h; ++j) {
      for (int i = 0; i < w; ++i) {
        field[j * w + i] = {gradient(i + bx, j + by, 3.11f, evolution),
                            gradient(i + bx, j + by, 10.71f, evolution)};
      }
    }
    parallelPass(plane, out, [&](float x, float y, std::size_t) {
      const float px = (x / plane.width / pitch - 10) * nx - bx;
      const float py = ((1 - y / plane.height) / pitch - 10) * ny - by;
      const int left = std::clamp(int(px), 0, w - 2), top = std::clamp(int(py), 0, h - 2);
      const float u = px - left, v = py - top;
      const float wu = smoothStep(0, 1, u), wv = smoothStep(0, 1, v);
      Color pack{};
      for (int axis = 0; axis < 2; ++axis) {
        const auto dot = [&](int i, int j) {
          const auto& g = field[(top + j) * w + left + i][axis];
          return g[0] * (u - i) + g[1] * (v - j);
        };
        const float noise = std::lerp(std::lerp(dot(0, 0), dot(1, 0), wu),
                                      std::lerp(dot(0, 1), dot(1, 1), wu), wv);
        // Each displacement occupies two UNORM8 channels before upsampling.
        const float encoded = (.5f + noise * .5f) * 255;
        pack[2 * axis] = std::floor(encoded);
        pack[2 * axis + 1] = fraction(encoded) * 255;
      }
      return pack;
    });
  }

  void draw(const Sampler& image, Pixels src, Output out, std::vector<std::uint8_t>& scratch) const {
    if (amount == 0) {
      std::copy(src.begin(), src.end(), out.begin());
      return;
    }
    const Sampler plane(std::max(1.f, image.width * quality), std::max(1.f, image.height * quality));
    scratch.resize(plane.width * plane.height * 4);
    displacement(plane, scratch);
    const float scale = amount * 3 * std::min(image.width, image.height);
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      auto n = texture(plane, scratch, {x / image.width, y / image.height});
      for (auto& value : n) value = std::floor(value * 16 + .5f) / 16;
      UV uv{(x + scale * ((n[0] + n[1] / 255) / 255 - .5f)) / image.width,
            (y - scale * ((n[2] + n[3] / 255) / 255 - .5f)) / image.height};
      if (reflect) uv = {mirror(uv.u), mirror(uv.v)};
      if (!uv.inside()) return Color{};
      auto pixel = texture(image, src, uv);
      for (auto& value : pixel) value = std::floor(value + (value < 128 ? 17.f : 15.f) / 32);
      return pixel;
    });
  }
};

}  // namespace qcut::transitions::ae
