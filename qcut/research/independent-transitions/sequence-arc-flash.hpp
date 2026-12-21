#pragma once

#include "ae-archive.hpp"
#include "ae-transform.hpp"
#include "sequence-curve.hpp"
#include "sequence-color-cube.hpp"
#include "arc-spectrum.hpp"
#include "arc-light.hpp"
#include "arc-edges.hpp"

namespace qcut::transitions {

class ArcFlash {
  using Texture = ae::MediaArchive::Texture;
  Texture grade_;
  std::vector<std::uint8_t> frame_;

  using Plane = std::vector<std::uint8_t>;
  Plane sobel_, source_, temp_, spectrum_, charge_, glow_, wide_;
  void field(const Sampler& image, float time, const Sampler& plane, Pixels base, Output out) {
    constexpr int count = 5;
    std::vector<ae::Turbulence::Octave> levels;
    levels.reserve(count);
    float total = 0;
    for (int i = 0; i < count; ++i) {
      const float gain = std::pow(.6f, i);
      levels.emplace_back(image, .5f, time, i, gain, ArcSpectrum::gradient);
      total += gain;
      ArcSpectrum::quintic(levels.back().x);
      ArcSpectrum::quintic(levels.back().y);
    }
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      // A closed gate contributes no light, regardless of the displacement field.
      const float gate = ae::texture(plane, spectrum_, {x / image.width, y / image.height})[0];
      if (gate == 0) return Color{0, 0, 0, 255};
      float u = 0, v = 0;
      for (const auto& layer : levels) {
        const auto n = layer.sample(int(x), int(image.height - y));
        u += layer.weight * n[0];
        v += layer.weight * n[1];
      }
      const float size = .1125f / total;
      const ae::UV p{x / image.width + u * size, y / image.height - v * size};
      if (p.u < 0 || p.u > 1 || p.v < 0 || p.v > 1) return Color{};
      const float z = ae::texture(plane, base, p)[0] * gate / 255;
      return Color{z, z, z, 255};
    });
  }

  ArcSpectrum spectrumField_;
  ArcEdges edges_;
  ArcLight light_;
  void illuminate(const Sampler& image, Pixels src, double t, double p) {
    const Sampler plane(std::max<std::size_t>(1, image.width * 7 / 10),
                        std::max<std::size_t>(1, image.height * 7 / 10));
    sobel_.resize(src.size());
    source_.resize(4 * plane.width * plane.height);
    spectrum_.resize(source_.size());
    temp_.resize(source_.size());
    charge_.resize(src.size());
    glow_.resize(src.size());
    wide_.resize(src.size());
    edges_.sobel(image, plane, src, sobel_);
    // The edge mask and the spectrum can independently extinguish the glow.
    const auto empty = [&](Pixels mask) {
      for (std::size_t i = 0; i < mask.size(); i += 4)
        if (mask[i]) return false;
      std::fill(charge_.begin(), charge_.end(), 0);
      std::fill(glow_.begin(), glow_.end(), 0);
      return true;
    };
    if (empty(sobel_)) return;
    edges_.soften(plane, sobel_, temp_, true);
    edges_.soften(plane, temp_, source_, false);
    const bool first = p < .35;
    const float pos = first ? (t - 33) / 14 : (t - 49) / 25;
    const float zoom = sequenceCurve(pos, {1. / 6, 1. / 6, 5. / 6, 5. / 6});
    const float bias = first ? .22f * (sequenceCurve(pos, {.167871547, .097390307, .14837713, 1}) - 1)
                             : -.22f * sequenceCurve(pos, {1, 0, .935935003, .841863851});
    spectrumField_.draw(plane, first ? .7f - .1f * zoom : .6f + .1f * zoom, bias, spectrum_);
    if (empty(spectrum_)) return;
    field(image, (360 + p * 400) / 36, plane, source_, charge_);
    // The edge accent uses the unmodified charge. Only the glow receives half a stop before
    // thresholding.
    ae::parallelPass(image, wide_, [&](float, float, std::size_t i) {
      auto c = readColor(charge_, i);
      for (int j = 0; j < 3; ++j) c[j] *= 1.1706199f;
      return c;
    });
    light_.screen(image, wide_, glow_, first ? .05f : 0, false);
    light_.screen(image, glow_, wide_, .10f, true);
    wide_.swap(glow_);
  }

  static ae::UV shake(double t) {
    constexpr int frames[]{49, 50, 52, 55, 58, 61, 64, 67, 70, 73, 76, 77};
    constexpr float x[]{0,         38,       -16.691012f, 10.12361f, -2.638635f, 1.664477f,
                        -.044385f, .992092f, .363437f,    .744736f,  .513466f,   0};
    constexpr float y[]{0,        -50,       21.961857f, -13.32054f, 5.640089f, -2.190101f,
                        .919442f, -.966591f, .177346f,   -.516487f,  -.095656f, 0};
    if (t <= 49 || t >= 77) return {0, 0};
    const auto j = std::upper_bound(std::begin(frames), std::end(frames), t) - std::begin(frames);
    const float time = (t - frames[j - 1]) / (frames[j] - frames[j - 1]);
    const auto shift = [&](const float* axis, float bounce) {
      const float slope = j == 4 ? bounce : j == 11 ? -.739708f : 1.f / 6;
      const float p = sequenceCurve(time, {1. / 6, slope, .53, 1});
      return std::lerp(axis[j - 1], axis[j], p) / 540;
    };
    return {shift(x, .21239589f), shift(y, .18810782f)};
  }

 public:
  ArcFlash(ae::MediaArchive& archive, const Texture& plate) : grade_(archive.readTexture()) {
    ae::checkMedia(plate.size.width == 600 && plate.size.height == 600 && plate.frames.size() == 41);
    if (grade_.size.width != 512 || grade_.size.height != 512 || grade_.frames.size() != 1)
      throw std::runtime_error("Arc Flash requires a single 512x512 color cube");
  }

  void render(const Sampler& image, ae::MediaArchive& archive, Texture& atlas, Pixels a, Pixels b,
              Output out, double p) {
    const auto bolts = archive.fetch(atlas, std::min(40, int(p * 41)));
    const auto lut = archive.fetch(grade_, 0);
    const double t = (36 + 40 * p) * 77 / 76;
    const auto offset = shake(t);
    const float amount = .5f * (sequenceCurve((t - 42) / 3, {1. / 6, .13333333, .53, 1}) -
                                sequenceCurve((t - 52) / 19, {.15155896, .365405338, .377338262, 1}));
    const auto src = p < .35 ? a : b;
    illuminate(image, src, t, p);
    Pixels graded = src;
    if (amount != 0 || src.data() == out.data()) {
      frame_.resize(out.size());
      ae::parallelPass(image, frame_, [&](float, float, std::size_t i) {
        return sequenceColorCube(lut, readColor(src, i), amount);
      });
      graded = frame_;
    }
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float u = x / image.width, v = y / image.height;
      auto c = ae::texture(image, graded, {ae::mirror(u - offset.u), ae::mirror(v - offset.v)});
      const auto spark =
          ae::texture(image, charge_, {ae::mirror(u - offset.u), ae::mirror(v - offset.v)});
      const auto halo = ae::texture(image, glow_,
                                    {ae::mirror(u - offset.u + (p < .35 ? 3.4f / 1080 : 0)),
                                     ae::mirror(v - offset.v - (p < .35 ? 22.1f / 1080 : 0))});
      for (int j = 0; j < 3; ++j)
        c[j] += halo[j] * (1 - c[j] / 255) +
                .08f * std::clamp(1.48f * spark[j] - .48f * .501f * 255, 0.f, 255.f);
      const auto light = ae::texture(atlas.size, bolts, {u, v});
      for (int j = 0; j < 3; ++j) c[j] += light[j] * (1 - c[j] / 255);
      return c;
    });
  }
};

}  // namespace qcut::transitions
