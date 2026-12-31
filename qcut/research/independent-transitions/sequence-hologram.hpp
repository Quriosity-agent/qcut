#pragma once
#include "ae-archive.hpp"
#include "sequence-pipeline.hpp"
#include "ae-blur.hpp"
#include "ae-turbulence.hpp"
#include "hologram-glow.hpp"
#include "hologram-tone.hpp"
#include "sequence-curve.hpp"
#include "sequence-films.hpp"
namespace qcut::transitions {
class Hologram {
  using Texture = ae::MediaArchive::Texture;
  using Buffer = std::vector<std::uint8_t>;
  HologramGlow bloom_;
  HologramTone tone_;
  Buffer base_, signal_, subject_, scans_, tmp_, side_;
  struct Phase {
    float takeB, black, signal, dx, dy, warpA, warpB, gain, seed;
  };
  static Phase at(double progress) {
    // Native time is advanced by 1 ms on a 30 fps clock.
    const double t = progress * 10 + .03;
    const auto curve = [&](double lo, double hi, ae::Easing e = {1. / 3, 0, 2. / 3, 1}) {
      return scriptedSequenceCurve((t - lo) / (hi - lo), e, 17);
    };
    const int frame = std::min(8, int(t));
    const double frac = curve(frame, frame + 1, {1. / 6, 1. / 6, 5. / 6, 5. / 6});
    const auto pick = [&](const std::array<float, 10>& track) {
      return float(std::lerp(track[frame], track[frame + 1], frac));
    };
    const float takeB = pick({0, 0, 0, 0, 1, 0, 0, 1, 1, 1});
    const float black = pick({0, 1, 1, 0, 1, 1, 0, 1, 1, 0});
    const float signal = pick({0, .25f, .15f, 1, 1, 1, 0, .25f, .15f, 0});
    const float dx = pick({0, 15.994266f, -27.926558f, 16.746233f, -2.537235f, -29.90963f,
                           12.881718f, -24.917365f, 38.03805f, 0});
    const float dy =
        pick({0, 7.423656f, -7.412818f, 0, 26.607516f, -23.042133f, 0, 39.108608f, -14.070005f, 0});
    const float first = 300 * (curve(1, 4) - curve(4, 8)) / 1080;
    const auto pulse = [&](int start, int stop) {
      return curve(start, start + 1) - curve(start + 1, stop, {1. / 3, 0, 0, 1});
    };
    const float second = (263.8462 * pulse(0, 3) + 389.643417 * pulse(3, 6) + 300 * pulse(6, 8) +
                          143.8462 * pulse(8, 11)) /
                         1080;
    const float gain = 4.8 * (curve(2, 4, {1, 0, .85, 3.649687725 / 6}) -
                              curve(4, 6, {.15, 1 - 3.464798829 / 6, 0, 1}));
    return {takeB, black, signal, dx, dy, first, second, gain, float(25 * (1.5 + t / 30))};
  }
  using Noise = ae::Turbulence;
  static Noise::Pair gradient(float x, float y, float phase) {
    const float seed = Noise::phaseSeed(x, y);
    const float tick = phase + seed;
    auto sample = [&](float t) {
      const auto v = Noise::hash(x, y, 34.532f + t * 4.412f + .3973f, 15.434f);
      const float sum = v[0] + v[1] + .523f;
      return Noise::Pair{Noise::fraction(std::fma(sum, v[1], seed)),
                         Noise::fraction(std::fma(sum, v[0], seed))};
    };
    auto a = sample(std::floor(tick)), b = sample(std::floor(tick) + 1);
    for (int i = 0; i < 2; ++i) a[i] = 2 * std::lerp(a[i], b[i], Noise::fraction(tick)) - 1;
    return a;
  }
  void spectrum(const Sampler& image, float phase) {
    const float pitch = 7.2f / std::min(image.width, image.height);
    const float w = pitch * image.width, h = pitch * image.height;
    const auto fade = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); };
    scans_.resize(image.width * image.height);
    ae::parallelRows<16384>(image, [&](std::size_t start, std::size_t end) {
      for (std::size_t j = start; j < end; ++j) {
        const float y = ((1 - (j + .5f) / image.height) * 1000.f - 10) * h;
        const float v = Noise::fraction(y);
        float last = INFINITY;
        Noise::Pair corners[2][2];
        for (unsigned i = 0; i < image.width; ++i) {
          const float x = (((i + .5f) / image.width) * .1f - 10) * w;
          const float u = Noise::fraction(x);
          if (last != std::floor(x)) {
            last = std::floor(x);
            for (int a = 0; a < 2; ++a)
              for (int b = 0; b < 2; ++b)
                corners[b][a] = gradient(last + a, std::floor(y) + b, phase);
          }
          auto row = [&](int b) {
            auto dc = [&](int a) {
              return corners[b][a][0] * (u - a) + corners[b][a][1] * (v - b);
            };
            return std::lerp(dc(0), dc(1), fade(u));
          };
          const float g = std::lerp(row(0), row(1), fade(v));
          scans_[j * image.width + i] = std::nearbyint(255 * std::clamp(.54f + .5f * g, 0.f, 1.f));
        }
      }
    });
  }
  static float luma(Color c) { return .299f * c[0] + .587f * c[1] + .114f * c[2]; }
  static Color tint(Color c, Color target, float strength) {
    const float lum = luma(c);
    for (int j = 0; j < 3; ++j) c[j] = std::lerp(c[j], target[j] * lum, strength);
    return ae::quantize(c);
  }
  void drawBand(const Sampler& im, Pixels src, Output dst, float delta, Color first, Color second,
                float amount, float opacity, float exposure, bool colorShift) {
    ae::parallelPass(im, dst, [&](float x, float y, std::size_t i) {
      auto c = tint(readColor(src, i), first, amount);
      const float shift = (2 * scans_[i / 4] / 255.f - 1) * delta;
      auto other = ae::quantize(sequence::sample(im, src, {x / im.width + shift, y / im.height}));
      if (colorShift) other = tint(other, first, amount);
      for (int j = 0; j < 3; ++j) c[j] += other[j] * (1 - c[j] / 255);
      c = ae::quantize(c);
      if (exposure != 1) {
        for (int j = 0; j < 3; ++j) c[j] *= exposure;
        c = ae::quantize(c);
      }
      return tint(c, second, opacity);
    });
  }

 public:
  explicit Hologram(const Texture& plate) {
    ae::checkMedia(plate.size.width == 512 && plate.size.height == 512 && plate.frames.size() == 1);
  }
  void render(const Sampler& im, ae::MediaArchive& archive, Texture& plate, Pixels a, Pixels b,
              Output out, double progress) {
    const auto p = at(progress);
    for (auto* data : {&base_, &signal_, &subject_, &tmp_, &side_}) data->resize(out.size());
    spectrum(im, p.seed);
    ae::parallelPass(im, base_, [&](float, float, std::size_t i) {
      return mixColor(readColor(a, i), readColor(b, i), p.takeB);
    });

    const auto cube = archive.fetch(plate, 0);
    ae::gammaBlurAxis(im, base_, side_, 8, false, false);
    ae::parallelPass(im, tmp_, [&](float, float, std::size_t i) {
      auto rgb = readColor(side_, i);
      for (int j = 0; j < 3; ++j) rgb[j] /= 1.0001f;
      return SequenceFilms::tint(plate.size, cube, rgb, 1);
    });
    tone_.apply(im, tmp_, signal_);
    constexpr Color moss{.58f, .72f, .42f, 1}, cyan{.62f, .72f, .51f, 1}, sage{.59f, .72f, .45f, 1};
    drawBand(im, signal_, tmp_, p.warpA, moss, moss, .7f, .5f, 1, false);
    bloom_.screen(im, tmp_, signal_, .15f, .03f, 2.5f, cyan);

    // Without segmentation, the subject branch receives the complete blend.
    drawBand(im, base_, tmp_, p.warpB, cyan, sage, .5f, .25f, std::exp2(1.f / 2.2f), true);

    bloom_.screen(im, tmp_, subject_, .2f, .15f, 3.2f, {.49f, .73f, .46f, 1});

    const float scale = std::min(im.width, im.height) / 1080.f;
    ae::parallelPass(im, tmp_, [&](float x, float y, std::size_t i) {
      const auto top = sequence::sample(im, subject_,
                                   {(x - p.dx * scale) / im.width, (y - p.dy * scale) / im.height});
      const auto c = readColor(base_, i);
      const float mix = p.black * luma(top) / (top[3] + .0255f);
      auto result = c;
      for (int j = 0; j < 3; ++j) {
        const float low = c[j] * (1 - p.black);
        result[j] = std::lerp(std::lerp(low, float(signal_[i + j]), p.signal), top[j], mix);
      }
      return result;
    });

    if (p.gain > 0)
      bloom_.screen(im, tmp_, out, .10f, .36f, p.gain, {.56f, .73f, .47f, 1});
    else
      std::copy(tmp_.begin(), tmp_.end(), out.begin());
  }
};
}  // namespace qcut::transitions
