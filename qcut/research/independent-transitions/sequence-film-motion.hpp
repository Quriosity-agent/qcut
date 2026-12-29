#pragma once

#include "ae-keyframes.hpp"
#include "ae-transform.hpp"
#include "sequence-sprites.hpp"

namespace qcut::transitions {

class SequenceFilmMotion {
  std::vector<std::uint8_t> scratch_, work_;

  static float ease(double t, ae::Easing curve, int steps = 14) {
    double lo = 0, hi = 1;
    for (int i = 0; i < steps; ++i) {
      const double mid = (lo + hi) / 2;
      if (ae::cubic(0, curve.x1, curve.x2, 1, mid) > t) hi = mid;
      else lo = mid;
    }
    return ae::cubic(0, curve.y1, curve.y2, 1, (lo + hi) / 2);
  }
  static float snap(float x) { return std::nearbyint(x * 256) / 256; }

  static void blur(const Sampler& image, Pixels input, Output out, float dx, float dy,
                   bool snow = false) {
    constexpr float motion[] = {.133571f, .233308f, .135928f, .051383f, .012595f};
    constexpr float distance[] = {1.407333f, 3.294215f, 5.351806f, 7.302940f};
    constexpr float fog[] = {.15317033f, .14489292f, .12264921f, .09290250f, .06297020f};
    const auto* weights = snow ? motion : fog;
    float ox[4], oy[4];
    for (int j = 0; j < 4; ++j) {
      const float d = snow ? distance[j] : (j + 1) / 4.f;
      ox[j] = snap(dx * d);
      oy[j] = snap(dy * d);
    }
    ae::parallelPass(image, out, [&](float x, float y, std::size_t k) {
      auto sum = readColor(input, k);
      for (auto& v : sum) v *= weights[0];
      for (int j = 0; j < 4; ++j) {
        const auto sample = [&](float u, float v) {
          if (snow) {
            u = edge(u, image.width);
            v = edge(v, image.height);
          }
          return sequence::texel(image.sampleXY(input, u, v));
        };
        const auto a = sample(x + ox[j], y + oy[j]);
        const auto b = sample(x - ox[j], y - oy[j]);
        for (int i = 0; i < 4; ++i) sum[i] += (a[i] + b[i]) * weights[j + 1];
      }
      return sequence::toBytes(sum);
    });
  }

  static void radial(const Sampler& im, Pixels input, Output out, float strength) {
    float scale[15];
    for (int j = 0; j < 15; ++j) scale[j] = 1 / (1 + strength * (j + 1) / 11);
    ae::parallelPass(im, out, [&](float x, float y, std::size_t) {
      Color sum{};
      for (const auto s : scale) {
        const auto c = im.sampleXY(input, sequencePixel(x, im.width, im.width, s),
                                   sequencePixel(y, im.height, im.height, s));
        for (int i = 0; i < 4; ++i) sum[i] += c[i];
      }
      for (auto& v : sum) v /= 15;
      return sum;
    });
  }

  static float edge(float value, float size) { return size - std::abs(size - std::abs(value)); }

 public:
  Pixels slide(const Sampler& im, Pixels a, Pixels b, double p) {
    const auto frame = float(40 * p);
    if (frame <= 9) return a;
    if (frame >= 26) return b;
    struct Position {
      float x, y;
    };
    constexpr Position keys[] = {
        {0.000000000f, 0.000000000f}, {0.011525332f, 0.009838372f}, {0.051365415f, 0.043847072f},
        {0.129931940f, 0.110913834f}, {0.259759624f, 0.221738672f}, {0.443094702f, 0.378239040f},
        {0.643183890f, 0.549041223f}, {0.802474491f, 0.685016499f}, {0.902786750f, 0.770646077f},
        {0.954149323f, 0.813692957f}, {0.979598046f, 0.834739008f}, {0.992246809f, 0.845289812f},
        {0.997882822f, 0.850049329f}, {0.999751907f, 0.851640141f}, {1.000000000f, 0.851851852f},
    };
    const auto t = std::max(frame - 12, 0.f);
    const auto [x0, y0] = keys[int(t)];
    const auto [x1, y1] = keys[int(t) + 1];
    const auto ox = x0 + (x1 - x0) * (t - int(t));
    const auto oy = y0 + (y1 - y0) * (t - int(t));
    const float w = im.width, h = im.height, slope = 23.f / 27;
    work_.resize(a.size());
    scratch_.resize(a.size());
    ae::parallelPass(im, work_, [&](float x, float y, std::size_t) {
      const float u = x - ox * w, v = y - oy * h;
      const auto color = u < 0 ? im.sampleXY(b, snap(u + w), snap(edge(v + slope * h, h)))
                               : im.sampleXY(a, snap(u), snap(edge(v, h)));
      return sequence::toBytes(sequence::texel(color));
    });
    const float strength = std::min((frame - 9) / 7, (26 - frame) / 10);
    const float scale = strength * strength * std::min(w, h) / (1080 * std::hypot(w, h * slope));
    const float dx = scale * w, dy = scale * h * slope;
    for (float d : {60.f / 7.3f, 15.f / 7.3f}) {
      blur(im, work_, scratch_, dx * d, dy * d, true);
      blur(im, scratch_, work_, dx * d / 2, dy * d / 2, true);
    }
    blur(im, work_, scratch_, -dy, dx, true);
    blur(im, scratch_, work_, -dy / 2, dx / 2, true);
    return work_;
  }

  Pixels fog(const Sampler& im, Pixels a, double p) {
    if (p <= 1. / 12) return a;
    scratch_.resize(a.size());
    work_.resize(a.size());
    const auto f = p >= 1. / 3 ? 1.f : ease(4 * p - 1. / 3, {1. / 3, 0, 5. / 6, 5. / 6}, 8);
    // Both step uniforms are set on every pass, yielding diagonal samples.
    float radius = f * 8.75f * std::min(im.width, im.height) / 720;
    for (int i = 0; i < 4; ++i) {
      blur(im, a, scratch_, radius, radius);
      blur(im, scratch_, work_, radius, radius);
      a = work_;
      radius *= .5f;
    }
    return work_;
  }

  struct Lens {
    Pixels data;
    float fov;
    Color sample(const Sampler& im, float x, float y) const {
      const auto r = std::hypot(x - im.width * .5f, y - im.height * .5f);
      const auto scale = 1 / (1 + r * fov * .5f / im.height);
      return im.sampleXY(data, sequencePixel(x, im.width, im.width, scale),
                         sequencePixel(y, im.height, im.height, scale));
    }
  };

  Lens lens(const Sampler& im, Pixels a, Pixels b, double p) {
    const double u = std::clamp((p - .5) * 1.8 + .5, 0., 1.);
    const auto src = u <= .5 ? a : b;
    if (u == 0 || u == 1) return {src, 0};
    scratch_.resize(a.size());
    work_.resize(a.size());
    float size, first, second, fov;
    if (u < .5) {
      size = 1 + 1.3f * ease(std::max(0., 4 * u - 1), {1, 0, 1, 1});
      first = second = .5f * std::max(0.f, ease(2 * u, {.45, -.25, .4, .7}));
      fov = 14.5f * ease(2 * u, {.34, 0, .34, 1});
    } else {
      const float z = 1 - ease(2 * u - 1, {0, 1, .39, 1});
      size = 1 - .75f * std::pow(z, .4f);
      first = .3f * std::sqrt(z);
      second = .2f * std::sqrt(z);
      fov = 1.4f * (1 - ease(2 * u - 1, {0, .73, .8, .99}));
    }
    ae::parallelPass(im, work_, [&](float x, float y, std::size_t) {
      const auto tx = ae::mirror((x / im.width - .5f) / size + .5f);
      const auto ty = ae::mirror((y / im.height - .5f) / size + .5f);
      return im.sampleXY(src, snap(tx * im.width), snap(ty * im.height));
    });
    radial(im, work_, scratch_, first);
    radial(im, scratch_, work_, second);
    return {work_, fov};
  }
};
}  // namespace qcut::transitions
