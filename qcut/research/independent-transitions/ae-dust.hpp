#pragma once
#include "ae-turbulence.hpp"

namespace qcut::transitions::ae {
#ifdef QCUT_METAL_PARTICLES
bool metalDustField(Output out);
bool metalDustSprites(const Sampler& image, Pixels source, Pixels mask, Pixels noise,
                      Output out, float progress, int columns, int rows);
#endif

class Dust {
  static Turbulence::Pair gradient(float i, float j, float variant, float) {
    const float phase = Turbulence::phaseSeed(i, j);
    const auto randomAngle = [&](float tick) {
      const float frequency = 17.266f + variant * .40155f + tick;
      const float x = Turbulence::fraction(frequency * i);
      const float y = Turbulence::fraction(frequency * j);
      const float d = std::fma(y, x + 7.717f, x * (y + 7.717f));
      const float a = std::fma(.7f, d, x), b = std::fma(.7f, d, y);
      return Turbulence::fraction(std::fma(a + (b + .2615f), a, phase));
    };
    const float angle =
        std::lerp(randomAngle(0), randomAngle(1) + .5f, smoothStep(0, 1, phase * .5f)) * 6.28318f;
    const float r = .85f + .15f * smoothStep(0, 1, Turbulence::fraction(phase * .3f * 7.6725f));
    return {r * std::cos(angle), r * std::sin(angle)};
  }

  // The displacement field is shared by all frames, including out-of-order seeks.
  struct Noise {
    static constexpr int side = 256;
    static_assert((side & (side - 1)) == 0);
    Sampler plane{side, side};
    std::vector<std::uint8_t> data;
    Noise() : data(plane.width * plane.height * 4) {
#ifdef QCUT_METAL_PARTICLES
      if (metalDustField(data)) return;
#endif
      Turbulence{1, 0, 1, 1, false, 8}.displacement(plane, data, gradient, true);
    }

    // The flow map tiles across the seam, even when the input and matte clamp.
    Color lookup(UV uv) const {
      const auto coord = [](float t) { return std::nearbyint(t * (side * 256)) / 256 - .5f; };
      const float x = coord(uv.u), y = coord(uv.v);
      const int col = int(std::floor(x)), row = int(std::floor(y));
      const auto texel = [&](int i, int j) {
        return readColor(data, 4 * ((j & (side - 1)) * side + (i & (side - 1))));
      };
      const auto scan = [&](int j) { return mixColor(texel(col, j), texel(col + 1, j), x - col); };
      return rgba8::texel(mixColor(scan(row), scan(row + 1), y - row));
    }
  };

  static Color sample(const Sampler& image, Pixels pixels, UV uv) {
    return rgba8::texel(texture(image, pixels, uv));
  }

  // Quad corners snap to 1/256 pixel.
  static float snap(float coordinate) { return std::nearbyint(coordinate * 256) / 256; }
  static int column(float edge, int limit) {
    return std::clamp(int(std::ceil(edge - .5f)), 0, limit);
  }
  // Output rows are flipped relative to the rasterizer. Pixel-center ties
  // belong to the left and bottom edges of a sprite in the output image.
  static int row(float edge, int limit) {
    return std::clamp(int(std::floor(edge + .5f)), 0, limit);
  }
  struct Sprite {
    UV center;
    float x, y, width, height, opacity;
    void draw(const Sampler& image, Pixels source, Output out, int cols, int rows) const {
      const float x0 = snap(x - width * .5f), x1 = snap(x + width * .5f);
      const float y0 = snap(y - height * .5f), y1 = snap(y + height * .5f);
      const int left = column(x0, image.width), right = column(x1, image.width);
      const int top = row(y0, image.height), bottom = row(y1, image.height);
      for (int j = top; j < bottom; ++j)
        for (int i = left; i < right; ++i) {
          // The rasterizer interpolates between the snapped corners, not the exact ones.
          const float u = (i + .5f - x0) / (x1 - x0) - .5f, v = (j + .5f - y0) / (y1 - y0) - .5f;
          const float edge = smoothStep(.45f, .5f, std::sqrt(u * u + v * v));
          const float weight = opacity * (1 - edge * std::clamp(20 * (1 - opacity), 0.f, 1.f));
          auto color = sample(image, source, {center.u + u / cols, center.v + v / rows});
          color[3] *= weight;
          const auto offset = 4 * (j * image.width + i);
          // Particle targets use source-alpha blending for all four channels.
          const auto mixed = mixColor(readColor(out, offset), color, color[3] / 255);
          for (unsigned k = 0; k < 4; ++k) out[offset + k] = rgba8::toByte(mixed[k] / 255);
        }
    }
  };

 public:
  static void draw(const Sampler& image, Pixels source, Pixels mask, Output out, float progress) {
    const float w = image.width, h = image.height, shortSide = std::min(w, h),
                longSide = std::max(w, h);
    const int cols = int(180 * w / shortSide) * 1.5f, rows = int(180 * h / shortSide) * 1.5f;
    if (std::size_t(cols) * rows > 2'000'000)
      throw std::invalid_argument("Dust grid exceeds particle budget");
    static const Noise noise;
#ifdef QCUT_METAL_PARTICLES
    if (metalDustSprites(image, source, mask, noise.data, out, progress, cols, rows)) return;
#endif
    std::fill(out.begin(), out.end(), 0);
    const float threshold = 1.3f * progress;
    // The instance order runs bottom-up within each column and controls overlap.
    for (int i = 0; i < cols; ++i)
      for (int j = rows - 1; j >= 0; --j) {
        const float u = (i + .5f) / cols, v = (j + .5f) / rows;
        const auto tone = sample(image, mask, {u, v});
        const float luma = (.299f * tone[0] + .587f * tone[1] + .114f * tone[2]) / 255;
        const float remaining = smoothStep(threshold - .3f, threshold, luma);
        if (remaining == 0) continue;
        const float opacity = std::sqrt(std::sqrt(remaining));
        if (sample(image, source, {u, v})[3] * opacity < 2.55f) continue;
        float dx = 0, dy = 0;
        if (remaining < 1) {
          const auto field =
              noise.lookup({u * w / longSide, 1 - (1 - v) * h / longSide});
          dx = shortSide * ((field[0] + field[1] / 255) / 255 - .5f) * std::pow(1 - remaining, .9f);
          dy = -shortSide * ((field[2] + field[3] / 255) / 255 - .5f) *
               std::pow(1 - remaining, 1.1f);
        }
        // The 60-degree camera sits at 1.733. Rounding its depth to sqrt(3) shifts edge coverage.
        const float perspective = std::sqrt(3.f) / (1.733f - .02f * (dx / w - dy / h));
        const float x = ((u - .5f) * w + dx) * perspective + w * .5f;
        const float y = ((v - .5f) * h + dy) * perspective + h * .5f;
        Sprite{{u, v}, x, y, w * perspective / cols, h * perspective / rows, opacity}.draw(
            image, source, out, cols, rows);
      }
  }
};
}  // namespace qcut::transitions::ae
