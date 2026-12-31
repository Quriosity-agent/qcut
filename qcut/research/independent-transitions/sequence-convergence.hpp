#pragma once

#include "ae-archive.hpp"
#include "sequence-convergence-blur.hpp"
#include "ae-layers.hpp"
#include "ae-fxaa.hpp"
#include "ae-transform.hpp"
#include "sequence-color-cube.hpp"
#include "sequence-light-blur.hpp"
#include "sequence-pipeline.hpp"
#include <array>

namespace qcut::transitions {

class Convergence {
  using Texture = ae::MediaArchive::Texture;
  const double step_;
  Texture grade_, matte_, vignette_;
  std::array<Texture, 4> flow_;
  std::vector<std::uint8_t> field_, next_, previous_, input_, noise_, base_, blur_, mask_, key_, lower_,
      upper_;

  static float fraction(float x) { return x - std::floor(x); }
  static float noiseAt(float x, float y, float seed, float cells) {
    const float sx = x * cells, sy = y * cells;
    const float ix = std::floor(sx), iy = std::floor(sy);
    const float dx = sx - ix, dy = sy - iy;
    const auto fade = [](float r) { return r * r * (10 + r * (6 * r - 15)); };
    const auto at = [&](float u, float v, float step) {
      float a = fraction((ix + u) * (step * .1031f));
      float b = fraction((iy + v) * (step * .1030f));
      float c = fraction((ix + u) * (step * .0973f));
      const float bias = 33.33f + seed;
      const float salt = std::fma(c, a + bias, std::fma(b, c + bias, a * (b + bias)));
      a += salt;
      b += salt;
      c += salt;
      return (dx - u) * (2 * fraction((a + b) * c) - 1) + (dy - v) * (2 * fraction((a + c) * b) - 1);
    };
    const auto octave = [&](float frequency) {
      const float step = frequency / cells;
      const float h = fade(dx);
      return std::lerp(std::lerp(at(0, 0, step), at(1, 0, step), h),
                       std::lerp(at(0, 1, step), at(1, 1, step), h), fade(dy));
    };
    return .6f * octave(500) + .4f * octave(300);
  }
  // The incoming seed is reused by the outgoing layer on the next step.
  std::vector<std::array<float, 2>> offsets_;
  std::size_t grainWidth_ = 0;
  float grainSeed_ = -1;
  void grainField(const Sampler& image, Pixels src, float seed, float grain) {
    const bool cached = grainSeed_ == seed && grainWidth_ == image.width &&
                        offsets_.size() == image.width * image.height;
    offsets_.resize(image.width * image.height);
    sequenceLightPass<4096>(image, noise_, [&](float x, float y, std::size_t i) {
      const float u = x / image.height, v = 1 - y / image.height;
      auto offset = [&](float s) {
        const float g = std::lerp(noiseAt(u, v, s, 512), noiseAt(u, v, s, 1024), 1.f / 11);
        return (255 * .88f) * g;
      };
      auto& pair = offsets_[i / 4];
      if (!cached) pair = {offset(seed), offset(seed + 2)};
      // The radial mask modifies the displacement field before warping.
      const auto radial =
          sequence::sample(vignette_.size, vignette_.pixels, {x / image.width, y / image.height});
      // Preserve the filtered vignette through the four overlay passes.
      const float d = radial[0] / 255;
      auto channel = [&](int k) {
        float a = src[i + k] / 255.f;
        for (int n = 0; n < 4; ++n) a = a < .5f ? 2 * a * d : 1 - 2 * (1 - a) * (1 - d);
        return std::lerp(std::nearbyint(a * 255), pair[k], grain);
      };
      return Color{channel(0), channel(1), 0, 255};
    });
    grainWidth_ = image.width;
    grainSeed_ = seed;
  }

  static float luma(Color c) { return .3f * c[0] + (150.f / 255) * c[1] + (28.5f / 255) * c[2]; }

  static Sampler scaled(const Sampler& image, float ratio) {
    auto dim = [ratio](std::size_t dim) { return std::max<std::size_t>(1, std::size_t(dim * ratio)); };
    return Sampler(dim(image.width), dim(image.height));
  }
  static void allocate(const Sampler& image, std::vector<std::uint8_t>& p) {
    p.resize(image.width * image.height * 4);
  }
  template <unsigned Channels = 4>
  void gaussian(const Sampler& image, const Sampler& target, std::vector<std::uint8_t>& pixels,
                int radius) {
    if (radius <= 0) return;
    allocate(target, blur_);
    sequenceLightBlur<Channels, 2048>(target, pixels, blur_, radius, false, true,
                                     ConvergenceBlur::spacing(image, target, false));
    sequenceLightBlur<Channels, 2048>(target, blur_, pixels, radius, true, true,
                                     ConvergenceBlur::spacing(image, target, true));
  }
  void thresholds(const Sampler& image, Pixels src, bool incoming, float t) {
    const auto small = scaled(image, .34f);
    // These controls use each key's own clock. The upper middle cutoff is its complement.
    const float low = 85 + 85 * (incoming ? 1 - ConvergenceMotion::key(t, 0, 10, .001f, .5f)
                                          : ConvergenceMotion::key(t, 44, 60, 1, .999f));
    const float light = 140 + 93 * (incoming ? 1 - ConvergenceMotion::key(t, 0, 12, .22f, .78f) +
                                                   ConvergenceMotion::key(t, 49, 60, .696f, .8972f)
                                             : 1 - ConvergenceMotion::key(t, 0, 13, .0718f, .2458f) +
                                                   ConvergenceMotion::key(t, 40, 60, .22f, .78f));
    const float highlight = incoming ? 210 + 45 * (1 - ConvergenceMotion::key(t, 0, 18, .27f, .31f) +
                                                   ConvergenceMotion::key(t, 18, 60, .3186f, .4065f))
                                     : 205 + 50 * (1 - ConvergenceMotion::key(t, 0, 5, .001f, .58f) +
                                                   ConvergenceMotion::key(t, 5, 60, .69f, .73f));
    const float high = 255 - low;
    allocate(small, mask_);
    allocate(small, lower_);
    allocate(small, upper_);
    sequenceLightPass<2048>(small, lower_, [&](float x, float y, std::size_t) {
      const auto c = sequence::sample(image, src, {x / small.width, y / small.height});
      return Color{luma(c) >= low ? 255.f : 0.f, 0, 0, 0};
    });
    gaussian<1>(image, small, lower_, 33);
    sequenceLightPass<4096>(image, key_, [&](float x, float y, std::size_t i) {
      const auto amount = sequence::sample(small, lower_, x / image.width, y / image.height)[0] / 255.f;
      auto c = readColor(src, i);
      for (auto& ch : c) ch = sequence::toByte(ch / 255 * amount);
      return c;
    });
    sequenceLightPass<2048>(small, mask_, [&](float x, float y, std::size_t) {
      const ae::UV uv{x / small.width, y / small.height};
      const auto c = sequence::sample(image, src, uv);
      const auto lower = sequence::sample(image, key_, uv);
      const float l = luma(c);
      return Color{0, luma(lower) < high ? 255.f : 0.f, l >= light ? 255.f : 0.f,
                   l >= highlight ? 255.f : 0.f};
    });
    gaussian(image, small, mask_, 33);
    sequenceLightPass<2048>(small, upper_, [&](float x, float y, std::size_t) {
      const ae::UV uv{x / small.width, y / small.height};
      const auto c = sequence::sample(image, src, uv);
      return Color{luma(c) < 90 ? 255.f : 0.f, 0, 0, 0};
    });
    gaussian<1>(image, small, upper_, 16);
  }
  Sampler prepareBand(const Sampler& image, Pixels src, bool incoming, float t, float controls,
                      int layer) {
    const auto small = scaled(image, .34f);
    allocate(image, base_);
    sequenceLightPass<4096>(image, base_, [&](float x, float y, std::size_t) {
      const float zoom = layer ? 1.f : 1.2f;
      const float u = .5f + zoom * (x / image.width - .5f), v = .5f + zoom * (y / image.height - .5f);
      if (u < 0 || u > 1 || v < 0 || v > 1) return Color{};
      auto c = sequence::sample(image, layer == 1 ? Pixels(key_) : src, {u, v});
      const float mask = sequence::sample(small, layer ? mask_ : upper_, {u, v})[layer] / 255.f;
      for (auto& ch : c) ch = sequence::toByte(ch / 255 * mask);
      return c;
    });
    if (layer) return image;
    const auto reduced = ConvergenceBlur::reduced(image, t);
    const int radius = ConvergenceBlur::taps(incoming, controls);
    if (!radius && reduced.width == image.width && reduced.height == image.height) return image;
    allocate(reduced, blur_);
    ConvergenceBlur::horizontal(image, base_, reduced, blur_, radius);
    sequenceLightBlur<4, 2048>(reduced, blur_, base_, radius, true, true,
                                ConvergenceBlur::spacing(image, reduced, true));
    return reduced;
  }
  static Color screen(Color a, Color b) {
    for (int k = 0; k < 4; ++k)
      a[k] = sequence::toByte(std::fma(a[k] / 255 - 1, 1 - b[k] / 255, 1.f));
    return a;
  }
  static ae::UV cover(const Sampler& image, float u, float v) {
    const float size = std::max(image.width, image.height);
    return {.5f + (u - .5f) * image.width / size, .5f + (v - .5f) * image.height / size};
  }

  // A reduced pyramid of eight successive anisotropic blurs, in linear light.
  // Signal and coverage pass through the same screen and saturation stages.
  struct Halo {
    std::array<std::vector<std::uint8_t>, ConvergenceBlur::levels> chain;
    std::vector<std::uint8_t> scratch;
    static void filter(const Sampler& small, Pixels src, Output dst, int taps, float reach,
                       bool vertical) {
      std::array<float, ConvergenceBlur::maxTaps + 1> weights;
      float sum = 0;
      for (int k = 0; k <= taps; ++k) {
        const float d = taps ? float(k) / taps : 0;
        weights[k] = std::exp(-8 * d * d);
        sum += weights[k] * (k ? 2 : 1);
      }
      const float delta = reach * std::min(small.width, small.height) / 720.f;
      const int stride = vertical ? int(small.width * 4) : 4;
      const int limit = vertical ? int(small.height) : int(small.width);
      struct Kernel {
        int x;
        float u, w;
      };
      std::array<Kernel, 2 * ConvergenceBlur::maxTaps + 1> kernel;
      for (int j = -taps; j <= taps; ++j) {
        float pos = std::nearbyint(delta * j * 256) / 256;
        int index = std::floor(pos);
        kernel[j + taps] = {index, pos - index, weights[std::abs(j)]};
      }
      static const auto gamma = []() {
        std::array<float, 32769> values;
        for (int i = 0; i <= 32768; ++i) values[i] = 255 * std::pow(i / 32768.f, 1.f / 2.4f);
        return values;
      }();
      sequenceLightPass<2048>(small, dst, [&](float x, float y, std::size_t i) {
        const int center = vertical ? int(y) : int(x);
        const auto* ptr = src.data() + i - center * stride;
        const int first = std::max(0, center + kernel[0].x);
        const int last = std::min(limit - 1, center + kernel[2 * taps].x + 1);
        if (sequenceUniformSpan<4>(ptr, first, last, stride)) return readColor(src, i);
        Color c{};
        for (int j = 0; j <= 2 * taps; ++j) {
          const auto [offset, amount, weight] = kernel[j];
          const int a = std::clamp(center + offset, 0, limit - 1) * stride;
          const int b = std::clamp(center + offset + 1, 0, limit - 1) * stride;
          for (int k = 0; k < 4; ++k) {
            float v = ptr[a + k] + (ptr[b + k] - ptr[a + k]) * amount;
            c[k] += ConvergenceBlur::linearGlow(v) * weight;
          }
        }
        for (auto& k : c) {
          const float y = k / sum;
          k = y == 0      ? 0
              : y < .001f ? 255 * std::pow(y, 1.f / 2.4f)
                          : gamma[std::min(32768, int(y * 32768 + .5f))];
        }
        return c;
      });
    }
    void build(const Sampler& image, const Sampler& small, Pixels src, bool initialHighlight) {
      allocate(small, scratch);
      const float dx = ConvergenceBlur::glowX * ConvergenceBlur::spacing(image, small, false);
      const float dy = ConvergenceBlur::glowY * ConvergenceBlur::spacing(image, small, true);
      for (unsigned k = 0; k < chain.size(); ++k) {
        allocate(small, chain[k]);
        const auto [taps, spacing] = ConvergenceBlur::haloKernel(k, initialHighlight);
        if (!taps) {
          if (k) {
            chain[k] = chain[k - 1];
          } else {
            sequenceLightPass<2048>(small, chain[k], [&](float x, float y, std::size_t) {
              return sequence::toBytes(sequence::sample(image, src, x / small.width, y / small.height));
            });
          }
          continue;
        }
        if (k) {
          filter(small, chain[k - 1], scratch, taps, spacing * dx, false);
        } else {
          ConvergenceBlur::horizontal<true>(image, src, small, scratch, taps);
        }
        filter(small, scratch, chain[k], taps, spacing * dy, true);
      }
    }
    Color apply(const Sampler& small, ae::UV uv, Color c, float intensity) const {
      // Screen is nonlinear. Each level must be interpolated at the output pixel first.
      Color transmission{1, 1, 1, 1};
      for (unsigned k = 0; k < chain.size(); ++k) {
        const auto layer = sequence::sample(small, chain[k], uv.u, uv.v);
        const float weight = (k + 1) * intensity / (4 * 255);
        for (int j = 0; j < 4; ++j) transmission[j] *= std::max(0.f, 1 - layer[j] * weight);
      }
      for (int j = 0; j < 4; ++j) {
        const float a = transmission[j];
        const float halo = std::min(1.f, (1 - a * (1 - intensity + intensity * a)) * intensity / .65f);
        c[j] += (255 - c[j]) * halo;
      }
      const float value = std::max({c[0], c[1], c[2]});
      for (int j = 0; j < 3; ++j) c[j] = std::clamp(c[j] + (c[j] - value) * intensity * .2f, 0.f, c[3]);
      return c;
    }
  } halo_;

  void composite(const Sampler& image, Pixels src, Output dst, bool incoming, float t) {
    if (!incoming && t >= 40) {
      std::fill(dst.begin(), dst.end(), 0);
      return;
    }
    const auto bands = ConvergenceMotion::motion(incoming, t);
    // Only the outgoing script graph runs one update behind the renderer.
    const bool initial = !incoming && t <= 60 * step_ + .0001;
    const float controls = incoming ? t : initial ? 56.5743f : t - 60 * step_;
    const auto delayed = ConvergenceMotion::motion(incoming, controls);

    const float base =
        incoming ? ConvergenceMotion::ramp(t, 49, 57, ConvergenceMotion::smooth)
                 : ConvergenceMotion::ramp(t * (89. / 60), 3, 11, ConvergenceMotion::smooth, 1, 0);
    thresholds(image, src, incoming, controls);
    sequenceLightPass<4096>(image, dst, [&](float, float, std::size_t i) {
      auto c = readColor(src, i);
      for (auto& ch : c) ch *= base;
      return c;
    });
    for (int k = 0; k < 4; ++k) {
      auto band = bands[k];
      band.warp = delayed[k == 3 ? 2 : k].warp;
      band.bloom = delayed[k].bloom;
      if (band.alpha <= 0) continue;
      const auto dark = prepareBand(image, src, incoming, t, controls, k);
      sequenceLightPass<4096>(image, input_, [&](float x, float y, std::size_t i) {
        const float u = x / image.width, v = y / image.height;
        auto direction = [&](int ch) { return 1 - 2 * noise_[i + ch] / 255.f; };
        const float dx = direction(0), dy = direction(1);
        const float a = .5f + (u - .5f - dx * band.x - (k == 3 ? 89.f / 1080 : 0)) / band.scale;
        const float b = .5f + (v - .5f + dy * band.y - (k == 3 ? 251.f / 1080 : 0)) / band.scale;
        if (k == 0) {
          if (a < -.1f || a > 1.1f || b < -.1f || b > 1.1f) return Color{};
          return sequence::toBytes(sequence::sample(
              dark, base_, {.5f + (a - .5f) / 1.2f, .5f + (b - .5f) / 1.2f}));
        }
        if (a < 0 || b < 0 || a > 1 || b > 1) return Color{};
        return sequence::toBytes(sequence::sample(image, base_, {a, b}));
      });
      sequenceLightPass<4096>(image, field_, [&](float x, float y, std::size_t) {
        const float u = x / image.width, v = y / image.height;
        const auto uv = cover(image, u, v);
        const auto d = sequence::sample(flow_[k].size, flow_[k].pixels, uv.u, uv.v);
        const float amount = band.warp * 3;
        const auto c = sequence::sample(
            image, input_,
            {ae::mirror(u + (d[0] / 255 - .5f) * amount), ae::mirror(v - (d[1] / 255 - .5f) * amount)});
        return sequence::toBytes(c);
      });
      if (std::all_of(field_.begin(), field_.end(), [](std::uint8_t b) { return b == 0; })) continue;
      const bool initialHighlight = initial && k == 2;
      const float exposure = initialHighlight ? ConvergenceBlur::savedExposure
                                              : std::max(0.f, band.bloom) * (k == 3 ? .6f : .25f);
      const float glow = std::pow(exposure * .5f, 1.f / 2.4f);
      const auto small = scaled(image, .3f);
      if (glow > 0) halo_.build(image, small, field_, initialHighlight);
      sequenceLightPass<4096>(image, dst, [&](float x, float y, std::size_t i) {
        auto c = readColor(field_, i);
        if (glow > 0) c = halo_.apply(small, {x / image.width, y / image.height}, c, glow);
        // Glow is written to a cleared target with source-alpha blending, including coverage.
        if (k > 0) {
          const float alpha = c[3] / 255;
          for (auto& channel : c) channel = sequence::toByte(channel / 255 * alpha);
        }
        auto result = readColor(dst, i);
        for (int j = 0; j < 4; ++j)
          result[j] = result[j] * (1 - band.alpha * c[3] / 255) + c[j] * band.alpha;
        return result;
      });
    }
  }

  static float grading(bool incoming, float t) {
    if (incoming) return ConvergenceMotion::ramp(t, 30, 60, ConvergenceMotion::smooth, 1, 0);
    return ConvergenceMotion::ramp(t * (89. / 60), 0, 30, ConvergenceMotion::smooth);
  }

 public:
  Convergence(ae::MediaArchive& archive, const Texture& sparks, double step = 0)
      : step_(step),
        grade_(archive.readTexture()),
        matte_(archive.readTexture()),
        vignette_(archive.readTexture()),
        flow_{archive.readTexture(), archive.readTexture(), archive.readTexture(),
              archive.readTexture()} {
    const auto valid = [](const Texture& tex, std::size_t n, std::size_t frames) {
      ae::checkMedia(tex.size.width == n && tex.size.height == n && tex.frames.size() == frames);
    };
    valid(sparks, 720, 60);
    valid(grade_, 512, 1);
    valid(matte_, 500, 1);
    valid(vignette_, 1080, 1);
    for (const auto& tex : flow_) valid(tex, 500, 60);
  }
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& sparks, Pixels a, Pixels b,
              Output out, double progress) {
    const double p = std::round(progress * 1e6) / 1e6;
    const float t = 60 * p;
    const int frame = std::clamp(int(t), 0, 59);
    const auto flecks = archive.fetch(sparks, frame);
    for (auto* tex : {&grade_, &matte_, &vignette_}) archive.fetch(*tex, 0);
    // Offset videos lag by one plate tick, including the first visible sample.
    const int flowFrame = std::clamp(int(t) - 1, 0, 59);
    for (auto& tex : flow_) archive.fetch(tex, flowFrame);
    for (auto* pixels : {&input_, &previous_, &next_, &field_, &noise_, &key_})
      pixels->resize(out.size());
    // Round the two timestamps independently. One microsecond changes the outgoing noise field.
    const double prev = std::max(0., progress - step_);
    const float noiseA = ConvergenceMotion::ramp(p * 55, 0, 54, {.278159959, 0, .66666667, 1}, .5, .88);
    const float noiseB = ConvergenceMotion::ramp(p * 59, 0, 54, {.33333333, 0, .721836398, 1}, .88, .5);
    auto seed = [](double u) { return float(std::fmod(std::round(u * 1e6) * .001, 100.)); };
    if (t < 40) grainField(image, a, prev > 1e-6 ? seed(prev) : 42.905f, noiseA);
    composite(image, a, previous_, false, t);
    grainField(image, b, seed(p), noiseB);
    composite(image, b, next_, true, t);
    // The backdrop occupies ticks 23–60 of the 89-tick outgoing composition.
    const double tick = p * 89;
    const float fill = ConvergenceMotion::ramp(tick, 23, 60, {.26528, .31101, .30471, 1});
    const auto zoom = ConvergenceMotion::ramp(tick, 23, 60, {1. / 6, 1. / 6, 5. / 6, 5. / 6}, 1, 0);
    const float scale = 1 + zoom * (28.f / 115);
    // The backdrop samples the incoming grain before applying the separate animated zoom.
    if (fill > 0) {
      sequenceLightPass<4096>(image, input_, [&](float x, float y, std::size_t i) {
        auto coordinate = [&](float center, int channel) {
          const float delta = (2 * noise_[i + channel] / 255.f - 1) * (8.f / 75);
          return .5f + (center - .5f + delta) / 1.2f;
        };
        const float u = coordinate(x / image.width, 0), v = coordinate(y / image.height, 1);
        if (u < 0 || v < 0 || u > 1 || v > 1) return Color{};
        return sequence::toBytes(sequence::sample(image, b, {u, v}));
      });
    }
    const float leftGrade = t < 40 ? grading(false, t) : 0;
    const float rightGrade = grading(true, t);
    sequenceLightPass<4096>(image, field_, [&](float x, float y, std::size_t i) {
      const float u = x / image.width, v = y / image.height;
      const auto uv = cover(image, u, v);
      const auto dust = sequence::sample(sparks.size, flecks, uv.u, uv.v);
      // The LUT and sparks share one render target. Spark alpha masks the backdrop too.
      auto graded = [&](Pixels src, float intensity) {
        return screen(sequenceColorCube<true>(grade_.pixels, readColor(src, i), intensity), dust);
      };
      auto c = graded(next_, rightGrade);
      if (fill > 0 && c[3] < 255) {
        const auto bg = scale == 1
                            ? readColor(input_, i)
                            : sequence::sample(image, input_, .5f + (u - .5f) / scale,
                                               .5f + (v - .5f) / scale);
        const float q =
            fill * sequence::sample(matte_.size, matte_.pixels, {u, v})[0] / 255 * (1 - c[3] / 255);
        for (int j = 0; j < 3; ++j) c[j] += q * bg[j];
      }
      c = screen(graded(previous_, leftGrade), c);
      c[3] = 255;
      return c;
    });
    ae::fxaa<720, 1280>(image, field_, out);
  }
};
}  // namespace qcut::transitions
