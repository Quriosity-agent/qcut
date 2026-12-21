#pragma once

#include "ae-archive.hpp"
#include "ae-gaussian.hpp"
#include "ae-optics.hpp"

#include "sequence-curve.hpp"

namespace qcut::transitions {
class Tunnel {
  using Texture = ae::MediaArchive::Texture;
  using Buffer = std::vector<std::uint8_t>;
  Texture nx_, ny_;
  Buffer warp_, left_, right_, field_, blur_, scratch_;
  static constexpr ae::Easing ease{1. / 3, 0, 2. / 3, 1};
  static double phase(double f, double a, double b, ae::Easing shape = ease) {
    return scriptedSequenceCurve((f - a) / (b - a), shape);
  }
  static double scale(double f, bool incoming) {
    if (incoming) return 5 - 4 * phase(f, 15, 23, {.136039424, .000039521, .413745224, 1.000571248});
    return 1 - .7 * phase(f, 0, 15, {.931290463, .224116337, .81906924, .684517969});
  }

  void expose(const Sampler& im, Pixels src, Output dst, double t, bool incoming) {
    const float current = scale(std::max(29. / 31, t), incoming);
    const float prev = std::max(.4, scale(std::max(0., t - 29. / 31), incoming));
    if (current == 1 && prev == 1) {
      std::copy(src.begin(), src.end(), dst.begin());
      return;
    }
    std::array<float, 6> path;
    for (int n = 0; n < 6; ++n)
      path[n] = 1 / (current + (current - prev) * (.992f * n / 5 + (incoming ? .004f : 0.f)));
    const float minimum = incoming ? 14.512f : 11.251f;
    ae::parallelPass(im, dst, [&](float x, float y, std::size_t) {
      const float u = x / im.width - .5f, v = y / im.height - .5f;
      const float distance = std::abs(path.front() - path.back()) * std::sqrt(u * u + v * v);
      const int samples = int(std::lerp(minimum, 30.818f, smoothStep(0, .2f, distance)));
      Color sum{};
      for (int i = 0; i < samples; i++) {
        const float index = 5.f * i / (samples - 1);
        const int j = std::min(4, int(index));
        const float zoom = std::lerp(path[j], path[j + 1], index - j);
        auto col = ae::texture(im, src, {ae::mirror(u * zoom + .5f), ae::mirror(v * zoom + .5f)});
        for (int c = 0; c < 4; c++) sum[c] += col[c];
      }
      for (auto& c : sum) c /= samples;
      return sum;
    });
  }

  void vertical(const Sampler& im, Pixels src, Output dst, int n) {
    const float step = float(std::min(im.width, im.height)) / 720;
    std::array<float, 54> weights{};
    float total = 1;
    for (int j = 1; j <= n; ++j) {
      const float d = j * 3.75f / n;
      weights[j] = std::exp(-.5f * d * d);
      total += 2 * weights[j];
    }
    struct Tap {
      std::size_t a, b;
      float fraction, weight;
    };
    std::vector<Tap> taps;
    taps.reserve(im.height * 2 * n);
    for (std::size_t row = 0; row < im.height; row++) {
      for (int j = 1; j <= n; j++)
        for (float sign : {-1.f, 1.f}) {
          const float t = ae::mirror((row + .5f + j * step * sign) / im.height) * im.height;
          const float v = std::clamp(std::nearbyint(t * 256) / 256 - .5f, 0.f, float(im.height - 1));
          const std::size_t y = std::size_t(v);
          taps.push_back(
              {4 * y * im.width, 4 * std::min(y + 1, im.height - 1) * im.width, v - y, weights[j]});
        }
    }
    ae::parallelPass(im, dst, [&](float x, float y, std::size_t i) {
      auto sum = readColor(src, i);
      const auto column = std::size_t(x) * 4;
      const auto row = std::size_t(y) * 2 * n;
      for (int j = 0; j < 2 * n; ++j) {
        const auto tap = taps[row + j];
        for (int c = 0; c < 4; ++c) {
          const float a = src[tap.a + column + c], b = src[tap.b + column + c];
          sum[c] += (a + (b - a) * tap.fraction) * tap.weight;
        }
      }
      for (auto& c : sum) c /= total;
      return sum;
    });
  }

 public:
  Tunnel(ae::MediaArchive& archive, const Texture& mask)
      : nx_(archive.readTexture()), ny_(archive.readTexture()) {
    for (const auto* tex : {&nx_, &ny_})
      ae::checkMedia(tex->size.width == 540 && tex->size.height == 540 && tex->frames.size() == 1);
    ae::checkMedia(mask.size.width == 1080 && mask.size.height == 1080);
  }

  void render(const Sampler& im, ae::MediaArchive& archive, Texture& mask, Pixels a, Pixels b,
              Output out, double p) {
    using namespace ae;
    for (auto* v : {&warp_, &left_, &right_, &field_, &blur_}) v->resize(out.size());

    // The layer clock has 29 keys on a 31-frame composition, while the mask runs at 32.
    const double t = p * 29 * 29 / 31;
    const double mix =
        p * 29 < 15 ? 0 : .55 + .45 * phase(t, 15, 21, {.142569856, .000097402, 0, 1.009060355});
    if (mix < 1) {
      expose(im, a, warp_, t, false);
      radialLens(im, warp_, left_, 150 * phase(t, 0, 15), true, scratch_);
    }
    if (mix > 0) {
      float size = -.3 * (1 - phase(t, 15, 24, {.11111132, -.000213379, .377778189, .997928298}));
      archive.fetch(nx_, 0);
      archive.fetch(ny_, 0);
      parallelPass(im, field_, [&](float x, float y, std::size_t) {
        const float u = x / im.width, v = y / im.height;
        const UV uv{u * .5f + .25f, .75f - v * .5f};
        auto move = [&](const Texture& tex) {
          auto c = texture(tex.size, tex.pixels, uv);
          return ((c[0] + c[1] / 255) / 255 - .5f) * 3 * size;
        };
        return texture(im, b, {mirror(u + move(nx_)), mirror(v - move(ny_) * im.width / im.height)});
      });
      expose(im, field_, warp_, t, true);
      radialLens(im, warp_, right_,
                 172.099985 * (1 - phase(t, 15, 29, {.349218927, -.004000699, .285380728, .992650932})),
                 true, scratch_, {.5f, .5f}, LensAxis::Diagonal);
      archive.fetch(mask, std::min(31, int(p * 32)));
      if (mix >= 1)
        left_.swap(right_);
      else
        parallelPass(im, left_, [&](float x, float y, std::size_t i) {
          auto m = texture(mask.size, mask.pixels, {x / im.width, 1 - y / im.height})[0];
          return mixColor(readColor(left_, i), readColor(right_, i), mix * (1 - m / 255));
        });
    }
    const double dir = t < 19 ? phase(t, 12, 19, {.166666667, 0, .666666667, 1})
                              : 1 - phase(t, 19, 29, {.135999922, 3.5e-8, 0, .999999746});
    const double soft = t < 19 ? phase(t, 12, 19) : 1 - phase(t, 19, 29);

    if (dir < 1. / 53 && soft < .1) {
      std::copy(left_.begin(), left_.end(), out.begin());
      return;
    }
    vertical(im, left_, blur_, int(53 * dir));
    GaussianBlur::fullResolution(im, blur_, out, 10 * soft, scratch_);
  }
};
}  // namespace qcut::transitions
