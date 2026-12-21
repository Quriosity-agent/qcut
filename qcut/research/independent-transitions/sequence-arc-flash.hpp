#pragma once

#include "ae-archive.hpp"
#include "ae-transform.hpp"
#include "sequence-curve.hpp"
#include "sequence-color-cube.hpp"
#include "ae-turbulence.hpp"

namespace qcut::transitions {

class ArcFlash {
  using Texture = ae::MediaArchive::Texture;
  Texture grade_;
  std::vector<std::uint8_t> frame_;

  using Pair = ae::Turbulence::Pair;
  using Plane = std::vector<std::uint8_t>;
  Plane sobel_, source_, temp_, spectrum_, charge_, glow_, wide_, mask_, blur_;
  static Pair gradient(float x, float y, float variant, float seconds) {
    const bool staticField = seconds < 0;
    const auto frac = ae::Turbulence::fraction;
    const float phase = ae::Turbulence::phaseSeed(x, y);
    const float tick = staticField ? phase : phase + seconds;
    const float bias = staticField ? .3973f : variant < 4 ? .8031f : 3 * .8031f;
    const auto generate = [&](float frame) {
      auto [u, v] = ae::Turbulence::hash(x, y, std::fma(frame, 4.412f, 34.532f) + bias, 15.434f);
      const float n = u + (v + .523f);
      return Pair{frac(std::fma(n, v, phase)), frac(std::fma(n, u, phase))};
    };
    const auto a = generate(std::floor(tick)), b = generate(std::floor(tick) + 1);
    return {2 * std::lerp(a[0], b[0], frac(tick)) - 1, 2 * std::lerp(a[1], b[1], frac(tick)) - 1};
  }

  void field(const Sampler& image, float scale, float time, int count, float bias, const Sampler& plane,
             Pixels base, Output out) {
    const bool spectrum = time < 0;
    std::vector<ae::Turbulence::Octave> levels;
    float total = 0;
    for (int i = 0; i < count; ++i) {
      const float gain = std::pow(.6f, i);
      levels.emplace_back(image, scale, time, i, gain, gradient);
      total += gain;
      for (auto* axis : {&levels.back().x, &levels.back().y}) {
        for (auto& cell : axis->cells) {
          const float x = cell.fraction;
          cell.blend = x * x * x * (10 + x * (6 * x - 15));
        }
      }
    }
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      float u = 0, v = 0;
      for (const auto& layer : levels) {
        const auto n = layer.sample(int(x), int(image.height - y));
        u += layer.weight * n[0];
        v += layer.weight * n[1];
      }
      if (spectrum) {
        const float light = 255 * (.49952f + (bias + .5f * u / total) * 16.28f);
        return Color{light, light, light, 255};
      }
      const float size = .1125f / total;
      const ae::UV p{x / image.width + u * size, y / image.height - v * size};
      if (p.u < 0 || p.u > 1 || p.v < 0 || p.v > 1) return Color{};
      const float z = ae::texture(plane, base, p)[0] *
                      ae::texture(plane, spectrum_, {x / image.width, y / image.height})[0] / 255;
      return Color{z, z, z, 255};
    });
  }

  static void soften(const Sampler& src, const Sampler& dst, Pixels input, Output output,
                     bool horizontal) {
    const float step = std::min(src.width, src.height) / 720.f;
    ae::parallelPass(dst, output, [&](float x, float y, std::size_t) {
      float total = 0, norm = 0;
      for (int i = -4; i <= 4; ++i) {
        const float k = std::exp(-.5f * i * i * std::pow(15.f / 16, 2.f));
        const float v = src.sampleXY(input, x * src.width / dst.width + (horizontal ? i * step : 0),
                                     y * src.height / dst.height + (horizontal ? 0 : i * step))[0];
        total += std::pow(v / 255, 2.2f) * k;
        norm += k;
      }
      const float c = std::pow(total / norm, 1 / 2.2f) * 255;
      return Color{c, c, c, 255};
    });
  }

  static void bloomPass(const Sampler& src, const Sampler& dst, Pixels input, Output output, float width,
                        int quality, bool horizontal) {
    const float scale = width * dst.width;
    const float step = std::max(1.f, 1.4f * scale / quality);
    float coeff[21][3]{};
    int taps = 0;
    Color norm{1, 1, 1};
    for (float d = 1; d <= scale * 1.4f && taps < quality; d += step) {
      for (int i = 0; i < 3; ++i) {
        const float r = scale * (1 + .2f * i);
        coeff[taps][i] = d > r ? 0 : std::exp(-2.88f * d * d / (r * r));
        norm[i] += 2 * coeff[taps][i];
      }
      ++taps;
    }
    ae::parallelPass(dst, output, [&](float x, float y, std::size_t) {
      auto sample = [&](float d) {
        return ae::texture(
            src, input,
            {(x + (horizontal ? d : 0)) / dst.width, (y + (horizontal ? 0 : d)) / dst.height});
      };
      auto c = sample(0);
      for (int t = 0; t < taps; ++t) {
        const auto a = sample(1 + t * step), b = sample(-1 - t * step);
        for (int i = 0; i < 3; ++i) c[i] += (a[i] + b[i]) * coeff[t][i];
      }
      for (int i = 0; i < 3; ++i) c[i] /= norm[i];
      return c;
    });
  }

  void bloom(const Sampler& image, Pixels src, Output out, float threshold, bool wide) {
    const std::size_t width = std::min<std::size_t>(image.width, 180);
    const Sampler small(width, std::max<std::size_t>(1, width * image.height / image.width));
    const Sampler pre = small;
    mask_.resize(4 * pre.width * pre.height);
    blur_.resize(4 * small.width * small.height);
    temp_.resize(blur_.size());
    ae::parallelPass(pre, mask_, [&](float x, float y, std::size_t) {
      auto c = ae::texture(image, src, {x / pre.width, y / pre.height});
      float sum = c[0] + c[1] + c[2];
      float k = 0;
      for (int i = 0; i < 3; ++i) k += std::max(0.f, c[i] - 255 * threshold);
      for (int i = 0; i < 3; ++i) c[i] *= k / std::max(1e-6f, sum) / (1 - threshold);
      return c;
    });
    bloomPass(pre, small, mask_, temp_, wide ? .15f : .03f, wide ? 20 : 10, true);
    bloomPass(small, small, temp_, blur_, wide ? .15f : .03f, wide ? 20 : 10, false);
    const Color tint = wide ? Color{252, 229, 205} : Color{252, 238, 223};
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      auto c = readColor(src, i);
      auto l = ae::texture(small, blur_, {x / image.width, y / image.height});
      for (int j = 0; j < 3; ++j) c[j] += (255 - c[j]) * l[j] * tint[j] * (wide ? 6 : 3) / (255 * 255);
      return c;
    });
  }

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
    const float d = std::min(image.width, image.height) / 720.f;
    ae::parallelPass(image, sobel_, [&](float x, float y, std::size_t) {
      auto at = [&](int dx, int dy) {
        const auto c = image.sampleXY(src, x + dx * d, y + dy * d);
        return (c[0] + c[1] + c[2]) * (.333f / 255);
      };
      const float tl = at(-1, -1), tr = at(1, -1), bl = at(-1, 1), br = at(1, 1);
      const float fx = tl - tr + bl - br + 2 * (at(-1, 0) - at(1, 0));
      const float fy = tl + tr - bl - br + 2 * (at(0, -1) - at(0, 1));
      const float z = fx * fx + fy * fy >= 1 ? 255 : 0;
      return Color{z, z, z, 255};
    });
    // A flat or subpixel source cannot cross the Sobel threshold. Avoid building 15 noise grids.
    {
      bool any = false;
      for (std::size_t i = 0; i < sobel_.size(); i += 4)
        if (sobel_[i]) {
          any = true;
          break;
        }
      if (!any) {
        std::fill(charge_.begin(), charge_.end(), 0);
        std::fill(glow_.begin(), glow_.end(), 0);
        return;
      }
    }
    soften(image, plane, sobel_, temp_, true);
    soften(plane, plane, temp_, source_, false);
    const bool first = p < .35;
    const float pos = first ? (t - 33) / 14 : (t - 49) / 25;
    const float zoom = sequenceCurve(pos, {1. / 6, 1. / 6, 5. / 6, 5. / 6});
    const float bias = first ? .22f * (sequenceCurve(pos, {.167871547, .097390307, .14837713, 1}) - 1)
                             : -.22f * sequenceCurve(pos, {1, 0, .935935003, .841863851});
    field(plane, first ? .7f - .1f * zoom : .6f + .1f * zoom, -1, 10, bias, plane, {}, spectrum_);
    field(image, .5f, (360 + p * 400) / 36, 5, 0, plane, source_, charge_);
    bloom(image, charge_, glow_, first ? .05f : 0, false);
    bloom(image, glow_, wide_, .10f, true);
    ae::parallelPass(image, glow_, [&](float, float, std::size_t i) {
      auto c = readColor(wide_, i);
      for (int j = 0; j < 3; ++j) c[j] *= 1.1706199f;
      return c;
    });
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
    ae::checkMedia(plate.size.width == 600 && plate.size.height == 600 && plate.frames.size() == 41 &&
                   grade_.size.width == 512 && grade_.size.height == 512 && grade_.frames.size() == 1);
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
    frame_.resize(out.size());
    ae::parallelPass(image, frame_, [&](float, float, std::size_t i) {
      return sequenceColorCube(lut, readColor(src, i), amount);
    });
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float u = x / image.width, v = y / image.height;
      auto c = ae::texture(image, frame_, {ae::mirror(u - offset.u), ae::mirror(v - offset.v)});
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
