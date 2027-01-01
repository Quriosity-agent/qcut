#pragma once

#include "ae-layers.hpp"
#include "ae-raster.hpp"

namespace qcut::transitions::ae {

struct ParticleGrain {
  float scale;
  float contrast = .3f;
  float saturation = .3f;

  float power() const { return 2 / std::max(.1f, scale); }
};

enum class ScatterInput { Band, Footage };

#ifdef QCUT_METAL_AE_MOTION
bool metalParticleGrain(const Sampler&, std::span<float>, ParticleGrain settings);
bool metalConvergenceScatter(const Sampler&, Pixels, const Sampler&, Pixels, Output,
                             std::array<float, 4> shift, float scale,
                             ScatterInput input = ScatterInput::Band);
bool metalConvergenceFlow(const Sampler&, Pixels, const Sampler&, Pixels, Output, float warp);
bool metalConvergenceOffsets(const Sampler&, std::span<std::array<float, 2>>, float seed);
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

  struct Lattice {
    float x500, y500, x300, y300;

    float octave(float count, float seed) const {
      return .6f * noise<true>(x500 * count, y500 * count, 500 / count, seed) +
             .4f * noise<true>(x300 * count, y300 * count, 300 / count, seed);
    }

    float grain(float cells, float blend, float seed) const {
      return std::lerp(octave(cells, seed), octave(2 * cells, seed), blend);
    }

    // Secondary channels map to texels before normalizing. Moving the
    // reciprocal into the scale changes a lattice cell at some boundaries.
    static Lattice secondary(float u, float v, float aspect) {
      return {u * (aspect * 500) * (1.f / 500), v * 500 * (1.f / 500),
              u * (aspect * 300) * (1.f / 300), v * 300 * (1.f / 300)};
    }
  };

  struct PlateGrain {
    Lattice primary, secondary;

    PlateGrain(const Sampler& image, float u, float v)
        : PlateGrain(displacementScale(image), float(image.width) / image.height, u, v) {}

    std::array<float, 2> displacement(float seed) const {
      return {255 * .88f * primary.grain(512, 1.f / 11, seed),
              255 * .88f * secondary.grain(512, 1.f / 11, seed + 2)};
    }

    float particle(ParticleGrain style) const {
      return particle(style.power(), style.contrast, style.saturation);
    }

    float particle(float power, float contrast = .3f, float saturation = .3f) const {
      const float cells = std::exp2(std::floor(power)), blend = frac(power);
      const float red = primary.grain(cells, blend, 0);
      const float green = secondary.grain(cells, blend, 2);
      const float blue = secondary.grain(cells, blend, 4);
      const float gray = (.42f * red + 1.414f * green + .18f * blue) / 2.014f;
      const float gain = 1 + (contrast > 0 ? 10 * contrast : contrast);
      return gain * std::lerp(gray, red, 2 * saturation);
    }

   private:
    PlateGrain(std::array<float, 2> scale, float aspect, float u, float v)
        : primary{u * scale[0], v, u * scale[1], v},
          secondary(Lattice::secondary(u, v, aspect)) {}
  };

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
    const RasterGrid grid(im);
    const float aspect = float(im.width) / im.height;
    parallelPass(im, dst, [&](float x, float y, std::size_t i) {
      const auto uv = grid.seed(std::size_t(x), std::size_t(y), true);
      const float u = uv.u * aspect, v = uv.v;
      auto c = readColor(src, i);
      float a[3];
      for (int k = 0; k < 3; k++) {
        // The paper shader folds lattice spacing into each hash rate before
        // multiplying by the cell index. Reversing the order changes the grain.
        const float z = std::lerp(octave<true>(u, v, cells, 2 * k),
                                  octave<true>(u, v, cells * 2, 2 * k), frac(power));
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
