#pragma once

#include "ae-archive.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "sequence-color-cube.hpp"
#include "sequence-light-blur.hpp"
#include <array>

namespace qcut::transitions {

class Convergence {
  using Texture = ae::MediaArchive::Texture;
  Texture grade_, matte_, vignette_;
  std::array<Texture, 4> flow_;
  std::vector<std::uint8_t> field_, next_, previous_, input_, noise_, base_, blur_, mask_;

  struct Band {
    float x, y, scale, warp, alpha, bloom;
  };

  static float ease(float t, float a, float b) {
    const float f = std::clamp((t - a) / (b - a), 0.f, 1.f);
    return f * f * (3 - 2 * f);
  }
  // Sparse fits to the measured motion of the four luminance bands.
  static std::array<Band, 4> motion(bool incoming, float t) {
    auto track = [&](std::array<float, 7> knots) {
      const int i = std::clamp(int(t * .1f), 0, 5);
      const float x = t * .1f - i;
      const float y = knots[i], slope = knots[i + 1] - y;
      const float m = i ? (knots[i + 1] - knots[i - 1]) * .5f : slope;
      const float n = i < 5 ? (knots[i + 2] - y) * .5f : slope;
      return y + x * (m + x * (3 * slope - 2 * m - n + x * (m + n - 2 * slope)));
    };
    if (incoming) {
      const float fade = ease(t, 60, 57);
      const float high = fade * (1 - std::pow(std::max(0.f, 1 - t / 7.5f), 2.f));
      return {
          {{track({-1.33, -.91, -.53, -.23, -.05, 0, 0}), track({-.84, -.38, -.18, -.1, -.06, -.01, 0}),
            track({.5, .69, .8, .89, .95, .99, 1}), track({.5, .48, .43, .35, .22, .07, 0}),
            ease(t, 0, 23.5f) * fade, 0},
           {track({-1.67, -.94, -.48, -.21, -.07, -.01, 0}),
            track({-1.67, -.94, -.47, -.21, -.07, -.01, 0}), track({.5, .7, .82, .9, .96, .99, 1}),
            track({.4, .36, .27, .17, .09, .02, 0}),
            fade * (1 - std::pow(std::max(0.f, 1 - t / 14), 1.65f)), .4f * ease(t, 60, 0)},
           {track({-2.22, -1.14, -.57, -.27, -.13, -.04, 0}), track({-3, -1.87, -1, -.4, -.1, -.01, 0}),
            track({.5, .69, .8, .88, .95, .99, 1}), .3f * ease(t, 60, 0), high, 1.2f * ease(t, 57, 16)},
           {track({-1.67, -.97, -.66, -.49, -.4, -.35, -.33}), track({-.1, .21, .35, .43, .47, .49, .5}),
            1.15f, .33f - t * .00383f, high, 1.2f * ease(t, 60, 16)}}};
    }
    const float fade = ease(t, 0, 2), high = fade * ease(t, 41, 36);
    const float rise = ease(t, 0, 4);
    const float lightScale = t < 4 ? 1 + .07f * rise : track({1.07, 1.063, 1.02, .93, .81, .63, .5});
    return {{{track({0, .06, .24, .63, 1.06, 1.45, 1.67}), track({0, .09, .2, .4, .68, .94, 1.11}),
              track({1, 1.01, .97, .88, .74, .53, .5}), track({0, .12, .27, .38, .45, .49, .5}),
              fade * ease(t, 40, 26), 0},
             {track({0, .03, .16, .38, .68, 1.1, 1.67}), track({0, .02, .13, .33, .63, 1.07, 1.67}),
              track({1, 1.03, 1, .92, .79, .6, .5}), track({0, .04, .12, .22, .3, .37, .4}),
              fade * ease(t, 40.5f, 32), .4f * ease(t, 0, 57)},
             {t < 10 ? .0022f * t * t / (1 + .091f * t) : track({0, .115, .26, .47, .83, 1.38, 2.22}),
              t < 10 ? .00075f * t * t / (1 + .021f * t) : track({0, .062, .21, .58, 1.2, 2, 3}),
              lightScale, track({0, .06, .14, .2, .26, .29, .3}), high, 1.2f * ease(t, 0, 43)},
             {track({-.33, -.23, .07, .53, 1.05, 1.49, 1.67}), track({.5, .53, .58, .66, .77, .91, 1.1}),
              1.15f, .1f + t * .00383f, high, 1.2f * ease(t, 0, 33)}}};
  }

  static float fraction(float x) { return x - std::floor(x); }
  static float noiseAt(float x, float y, float seed, float cells) {
    const float sx = x * cells, sy = y * cells;
    const float ix = std::floor(sx), iy = std::floor(sy);
    const float dx = sx - ix, dy = sy - iy;
    const auto fade = [](float r) { return r * r * r * (10 + r * (6 * r - 15)); };
    const auto at = [&](float u, float v, float step) {
      float a = fraction((ix + u) * step * .1031f);
      float b = fraction((iy + v) * step * .1030f);
      float c = fraction((ix + u) * step * .0973f);
      const float salt = a * (b + 33.33f + seed) + b * (c + 33.33f + seed) + c * (a + 33.33f + seed);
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
  void grainField(const Sampler& image, float t) {
    const float seed = std::fmod(t * (1000.f / 60.f), 100.f);
    ae::parallelPass(image, noise_, [&](float x, float y, std::size_t) {
      const float u = x / image.height, v = 1 - y / image.height;
      auto offset = [&](float s) {
        const float g = std::lerp(noiseAt(u, v, s, 512), noiseAt(u, v, s, 1024), 1.f / 11);
        return 128.f + (255 * .88f) * g;
      };
      // The radial mask modifies the displacement field before warping.
      const auto radial =
          ae::texture(vignette_.size, vignette_.pixels, {x / image.width, y / image.height});
      return Color{offset(seed), offset(seed + 2), radial[0], 255};
    });
  }

  static float luma(Color c) { return .3f * c[0] + (150.f / 255) * c[1] + (28.5f / 255) * c[2]; }
  Sampler prepareBands(const Sampler& image, Pixels src, bool incoming, float t) {
    const float distance = incoming ? 60 - t : t;
    const float light =
        incoming ? 140.f + 93.f * ease(t, 12, 0) + 93.f * ease(t, 49, 60)
                 : 140.f + 99.f * std::pow(std::max(0.f, 1 - t / 13), 2.45f) + 95.f * ease(t, 39, 60);
    const float highlight = incoming ? 210 + 45 * (ease(t, 15, 0) + ease(t, 14, 57))
                                     : 205 + 50 * (ease(t, 6, 0) + ease(t, 16, 59));
    auto half = [](std::size_t dim) { return std::max<std::size_t>(1, dim / 2); };
    const Sampler small(half(image.width), half(image.height));
    blur_.resize(small.width * small.height * 4);
    base_.resize(blur_.size());
    mask_.resize(blur_.size());
    ae::parallelPass(small, mask_, [&](float x, float y, std::size_t) {
      const auto c = ae::texture(image, src, {x / small.width, y / small.height});
      const float l = luma(c);
      return Color{l < 90 ? 255.f : 0.f, l >= 85 ? 255.f : 0.f, l >= light ? 255.f : 0.f,
                   l >= highlight ? 255.f : 0.f};
    });
    sequenceLightBlur(small, mask_, blur_, 33, false, true);
    sequenceLightBlur(small, blur_, mask_, 33, true, true);
    const int radius = int(27.5f * ease(distance, 0, 16));
    ae::parallelPass(small, base_, [&](float x, float y, std::size_t) {
      const float u = .5f + 1.2f * (x / small.width - .5f), v = .5f + 1.2f * (y / small.height - .5f);
      if (u < 0 || u > 1 || v < 0 || v > 1) return Color{};
      auto c = ae::texture(image, src, {u, v});
      const float mask = ae::texture(small, mask_, {u, v})[0] / 255;
      for (auto& ch : c) ch *= mask;
      return c;
    });
    if (radius) {
      sequenceLightBlur(small, base_, blur_, radius, false, true);
      sequenceLightBlur(small, blur_, base_, radius, true, true);
    }
    return small;
  }
  static Color screen(Color a, Color b) {
    for (int k = 0; k < 4; ++k) a[k] += b[k] * (1 - a[k] / 255);
    return a;
  }
  static ae::UV cover(const Sampler& image, float u, float v) {
    const float size = std::max(image.width, image.height);
    return {.5f + (u - .5f) * image.width / size, .5f + (v - .5f) * image.height / size};
  }

  void composite(const Sampler& image, Pixels src, Output dst, bool incoming, float t) {
    const auto bands = motion(incoming, t);
    const float grain = .5f + .38f * ease(incoming ? 60 - t : t, 0, 60);
    const float base = incoming ? ease(t, 49, 57) : ease(t, 7.5f, 2);
    const float grade = incoming ? ease(t, 60, 30) : ease(t, 0, 20);
    const auto dark = prepareBands(image, src, incoming, t);
    ae::parallelPass(image, dst, [&](float, float, std::size_t i) {
      auto c = readColor(src, i);
      for (auto& ch : c) ch *= base;
      return c;
    });
    for (int k = 0; k < 4; ++k) {
      const Band band = bands[k];
      if (band.alpha <= 0) continue;
      ae::parallelPass(image, input_, [&](float x, float y, std::size_t i) {
        const float u = x / image.width, v = y / image.height;
        auto direction = [&](int ch) {
          float a = src[i + ch] / 255.f;
          const float d = noise_[i + 2] / 255.f;
          for (int n = 0; n < 4; ++n) a = a < .5f ? 2 * a * d : 1 - 2 * (1 - a) * (1 - d);
          const float g = std::clamp(
              std::nearbyint(a * 255) * (1 - grain) + grain * (noise_[i + ch] - 128), 0.f, 255.f);
          return 1 - 2 * std::nearbyint(g) / 255;
        };
        const float dx = direction(0), dy = direction(1);
        const float a = .5f + (u - .5f - dx * band.x - (k == 3 ? .0824f : 0)) / band.scale;
        const float b = .5f + (v - .5f + dy * band.y - (k == 3 ? .2324f : 0)) / band.scale;
        if (k == 0) {
          if (a < -.1f || a > 1.1f || b < -.1f || b > 1.1f) return Color{};
          return ae::texture(dark, base_, {.5f + (a - .5f) / 1.2f, .5f + (b - .5f) / 1.2f});
        }
        if (a < 0 || b < 0 || a > 1 || b > 1) return Color{};
        auto c = ae::texture(image, src, {a, b});
        float factor = ae::texture(dark, mask_, {a, b})[k] / 255;
        if (k == 1) factor *= ease(luma(c) * factor, 180, 160);
        for (auto& ch : c) ch *= factor;
        return c;
      });
      ae::parallelPass(image, field_, [&](float x, float y, std::size_t i) {
        const float u = x / image.width, v = y / image.height;
        const auto d = ae::texture(flow_[k].size, flow_[k].pixels, cover(image, u, v));
        const float amount = band.warp * 3;
        const auto c = ae::texture(
            image, input_,
            {ae::mirror(u + (d[0] / 255 - .5f) * amount), ae::mirror(v - (d[1] / 255 - .5f) * amount)});
        auto result = readColor(dst, i);
        for (int j = 0; j < 4; ++j) {
          const float gain = j == 3 ? 1 : 1 + .2f * band.bloom;
          result[j] = result[j] * (1 - band.alpha * c[3] / 255) + gain * c[j] * band.alpha;
        }
        return result;
      });
      std::copy(field_.begin(), field_.end(), dst.begin());
    }
    ae::parallelPass(image, dst, [&](float, float, std::size_t i) {
      return sequenceColorCube(grade_.pixels, readColor(dst, i), grade, true);
    });
  }

 public:
  Convergence(ae::MediaArchive& archive, const Texture& sparks)
      : grade_(archive.readTexture()),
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
              Output out, double p) {
    const float t = 60 * p;
    const int frame = std::clamp(int(t), 0, 59);
    const auto flecks = archive.fetch(sparks, frame);
    for (auto* tex : {&grade_, &matte_, &vignette_}) archive.fetch(*tex, 0);
    // Offset videos expose the preceding sample at exact frame boundaries.
    for (auto& tex : flow_) archive.fetch(tex, std::clamp(int(std::ceil(t)) - 1, 0, 59));
    for (auto* pixels : {&input_, &previous_, &next_, &field_, &noise_}) pixels->resize(out.size());
    grainField(image, t);
    composite(image, a, previous_, false, t);
    composite(image, b, next_, true, t);
    const float fill = ease(t, 14, 34);
    const float scale = 1 + std::clamp(40 - t, 0.f, 24.f) * .01f;
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float u = x / image.width, v = y / image.height;
      auto c = readColor(next_, i);
      if (fill > 0 && c[3] < 255) {
        const auto bg =
            ae::texture(image, b, {.5f + (u - .5f) / scale - .107f, .5f + (v - .5f) / scale - .107f});
        const float q =
            fill * ae::texture(matte_.size, matte_.pixels, {u, v})[0] / 255 * (1 - c[3] / 255);
        for (int j = 0; j < 3; ++j) c[j] += q * bg[j];
      }
      c = screen(screen(readColor(previous_, i), c),
                 ae::texture(sparks.size, flecks, cover(image, u, v)));
      c[3] = 255;
      return c;
    });
  }
};
}  // namespace qcut::transitions
