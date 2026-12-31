#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions::ae {

#ifdef QCUT_METAL_AE_MOTION
bool metalConvergenceGrain(const Sampler&, std::span<std::array<float, 2>>, float seed);
bool metalParticleGrain(const Sampler&, std::span<float>, float power);
bool metalPaperGrain(const Sampler&, Pixels, Output, const std::array<float, 4>&);
#endif

class PrintGrain {
  static float frac(float v) { return v - std::floor(v); }
  static float fade(float t) { return t * t * (t * (t * 6 - 15) + 10); }
  template<bool foldSpacing>
  static float dot(float x, float y, float dx, float dy, float seed, float spacing) {
    // Folding the spacing into the hash frequencies changes the gradient on wide canvases.
    auto hash = [spacing](float cell, float rate) {
      return frac(foldSpacing ? cell * (spacing * rate) : (cell * spacing) * rate);
    };
    float a = hash(x, .1031f), b = hash(y, .1030f), c = hash(x, .0973f);
    float q;
    if constexpr (foldSpacing) {
      // Sum the seed before hashing. Fractional seeds cross exponent boundaries.
      const float bias = 33.33f + seed;
      q = std::fma(b, c + bias, a * (b + bias));
      q = std::fma(c, a + bias, q);
    } else {
      q = a * (b + 33.33f + seed) + b * (c + 33.33f + seed) + c * (a + 33.33f + seed);
    }
    a += q;
    b += q;
    c += q;
    return (2 * frac((a + b) * c) - 1) * dx + (2 * frac((a + c) * b) - 1) * dy;
  }
  template<bool foldSpacing>
  static float noise(float u, float v, float n, float seed) {
    float x = std::floor(u), y = std::floor(v);
    float dx = u - x, dy = v - y;
    float fx = fade(dx), fy = fade(dy);
    auto row = [&](float t) {
      return std::lerp(dot<foldSpacing>(x, y + t, dx, dy - t, seed, n),
                       dot<foldSpacing>(x + 1, y + t, dx - 1, dy - t, seed, n), fx);
    };
    return std::lerp(row(0), row(1), fy);
  }

 public:
  template<bool foldSpacing = false>
  static float octave(float u, float v, float cells, float seed) {
    return .6f * noise<foldSpacing>(u * cells, v * cells, 500 / cells, seed) +
           .4f * noise<foldSpacing>(u * cells, v * cells, 300 / cells, seed);
  }

  static std::array<float, 2> displacementScale(const Sampler& image) {
    // The two frequencies round differently before snapping to the noise lattice.
    const float aspect = float(image.width) / image.height;
    const auto scale = [aspect](float f) { return (aspect * f) * (1.f / f); };
    return {scale(500), scale(300)};
  }

  static float displacement(const std::array<float, 2>& scale, float u, float v, float seed) {
    const auto layer = [&](float count) {
      return .6f * noise<true>(u * scale[0] * count, v * count, 500 / count, seed) +
             .4f * noise<true>(u * scale[1] * count, v * count, 300 / count, seed);
    };
    return (255 * .88f) * std::lerp(layer(512), layer(1024), 1.f / 11);
  }

  static float particle(float u, float v, float power) {
    const float cells = std::exp2(std::floor(power));
    const auto grain = [&](float seed) {
      return std::lerp(octave<true>(u, v, cells, seed),
                       octave<true>(u, v, 2 * cells, seed), frac(power));
    };
    const float red = grain(0);
    const float gray = (.42f * red + 1.414f * grain(2) + .18f * grain(4)) / 2.014f;
    return 4 * std::lerp(gray, red, .6f);
  }

  static void draw(const Sampler& im, Pixels src, Output dst, float strength) {
    constexpr float scale = .22f, saturation = .66f;
    if (strength <= 0) {
      std::copy(src.begin(), src.end(), dst.begin());
      return;
    }
    const float power = 2 / scale, cells = std::exp2(std::floor(power));
#ifdef QCUT_METAL_AE_MOTION
    if (metalPaperGrain(im, src, dst, {strength, cells, frac(power), saturation})) return;
#endif
    parallelPass(im, dst, [&](float x, float y, std::size_t i) {
      const float u = x / im.height, v = 1 - y / im.height;
      auto c = readColor(src, i);
      float a[3];
      for (int k = 0; k < 3; k++) {
        float z =
            std::lerp(octave(u, v, cells, 2 * k), octave(u, v, cells * 2, 2 * k), frac(power));
        a[k] = .5f + 5.5f * z;
      }
      float avg = (a[0] * .42f + a[1] * 1.414f + a[2] * .18f) / 2.014f;
      float black = .5f * (1 - smoothStep(130, 150, c[0] * .299f + c[1] * .587f + c[2] * .114f));
      for (int k = 0; k < 3; k++) {
        float val = avg + (a[k] - avg) * 2 * saturation;
        float base = c[k] / 255;
        float overlay = base + std::min(base, 1 - base) * (2 * val - 1);
        float film = overlay + (1 - overlay) * black * std::max(2 * val - 1, 0.f);
        c[k] = std::lerp(c[k], film * 255, strength);
      }
      return c;
    });
  }
};

}  // namespace qcut::transitions::ae
