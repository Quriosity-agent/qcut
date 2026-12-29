#pragma once

#include "ae-blend.hpp"
#include "ae-brightness.hpp"
#include "ae-deep-glow.hpp"
#include "ae-gaussian.hpp"
#include "ae-layers.hpp"
#include "ae-prism.hpp"
#include "ae-raster.hpp"
#include "ae-wave-tracks.hpp"

namespace qcut::transitions::ae {

inline float softLight(float base, float light) {
  if (light < .5f) return base - (1 - 2 * light) * base * (1 - base);
  const float lift = base < .25f ? ((16 * base - 12) * base + 4) * base : std::sqrt(base);
  return base + (2 * light - 1) * (lift - base);
}

inline Color blendPlate(Color base, Color plate, WaveBlend mode, float opacity) {
  const float alpha = base[3];
  const float weight = opacity * plate[3] / 255;
  for (int j = 0; j < 3; ++j) {
    const float u = base[j] / std::max(.00255f, alpha);
    const float v = plate[j] / std::max(.00255f, plate[3]);
    float channel = u * v;
    if (mode == WaveBlend::SoftLight) channel = softLight(u, v);
    if (mode == WaveBlend::Overlay) channel = u < .5f ? 2 * u * v : 1 - 2 * (1 - u) * (1 - v);
    base[j] = std::lerp(base[j], channel * alpha + v * (255 - alpha), weight);
  }
  base[3] += weight * (255 - alpha);
  return base;
}

// Both displacement channels are normalized to the canvas width, even in portrait.
inline Color displace(const Sampler& image, Pixels source, const Color& map,
                      float x, float y, float dx, float dy,
                      const RasterGrid* grid = nullptr) {
  // Horizontal UV rounding matters before snapping the displaced sample to 1/256 texel.
  const float depth = map[0] / 127.5f - 1;
  const float dv = (map[1] / 127.5f - 1) * image.width * dy;
  const float u = grid ? grid->columns[std::size_t(x)][0] - depth * dx
                       : (x - depth * image.width * dx) / image.width;
  const UV uv{mirror(u), mirror((y - dv) / image.height)};
  return samplePlate(image, source, uv);
}

class WaveEffect {
  DeepGlow glow_;
  std::vector<std::uint8_t> matte_, scratch_, scene_;

  void prepareScene(const Sampler& image, Pixels a, Pixels b, Pixels plate, Output extracted,
                    const WaveParams& p) {
    // The extraction pass and the final luma matte use slightly different coefficients.
    parallelPass(image, extracted, [&](float, float, std::size_t i) {
      const auto c = readColor(plate, i);
      return .3f * c[0] + .5882353f * c[1] + .1117647f * c[2] > p.black ? c : Color{};
    });
    constexpr float amount = 60;
    auto blur = GaussianBlur::matte(image, amount, p.blurQuality);
    const auto& small = blur.size;
    matte_.resize(small.width * small.height * 4);
    scratch_.resize(matte_.size());
    parallelPass(small, matte_, [&](float x, float y, std::size_t) {
      return texture(image, extracted, {x / small.width, y / small.height});
    });
    blur.apply(image, amount, matte_, scratch_);
    scene_.resize(extracted.size());
    parallelPass(image, scene_, [&](float x, float y, std::size_t i) {
      const auto c = quantize(texture(small, matte_, {x / image.width, y / image.height}));
      const float luma = .299f * c[0] + .587f * c[1] + .114f * c[2];
      const float mask = (p.matte == WaveMatte::Alpha ? c[3] : luma) / 255;
      const auto front = readColor(b, i);
      auto base = p.hasBase ? readColor(a, i) : Color{};
      if (p.matte == WaveMatte::LumaThenFade) {
        return normal(quantize(normal(base, front, mask)), front, p.fade);
      }
      if (p.fade > 0) {
        const float coverage = p.matte == WaveMatte::InverseLumaUnderlay ? 1 - mask : 1;
        base = quantize(normal(base, front, p.fade * coverage));
      }
      return normal(base, front, mask);
    });
  }

 public:
  void render(const Sampler& image, Pixels a, Pixels b, Pixels plate, Output out,
              double time, std::string_view mode) {
    const auto p = WaveParams::evaluate(mode, time);
    prepareScene(image, a, b, plate, out, p);
    parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const auto map = readColor(plate, i);
      const auto pixel = displace(image, scene_, map, x, y, 0, p.displacement);
      return p.prism > 0 ? pixel : blendPlate(pixel, map, p.blend, p.opacity);
    });
    Pixels source = out;
    if (p.prism > 0) {
      const RadialPrism filter(p.prism, p.smoothness);
      parallelPass(image, scene_, [&](float x, float y, std::size_t i) {
        const auto pixel = quantize(filter.sample(image, out, x, y));
        return blendPlate(pixel, readColor(plate, i), p.blend, p.opacity);
      });
      source = scene_;
    }
    glow_.apply(image, source, out, p.exposure, p.glowQuality, p.threshold, p.radius);
    adjustBrightness(image, out, out, p.brightness);
  }
};

}  // namespace qcut::transitions::ae
