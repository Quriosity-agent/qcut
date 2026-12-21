#pragma once

#include "legacy-shutter.hpp"
#include "sequence-curve.hpp"

namespace qcut::transitions {

class ShakeRecede {
  const Sampler image_;
  AEInputs inputs_;
  std::vector<std::uint8_t> first_, second_;
  static constexpr ae::Easing ease{1. / 3, 0, 2. / 3, 1};

  static double pulse(double t, double start, double end, ae::Easing easing = ease) {
    return scriptedSequenceCurve((t - start) / (end - start), easing);
  }

  void outgoing(Pixels src, Output dst, double f) {
    const auto p = pulse(f, 0, 3, {.333333, 0, .666667, .761262});
    const auto q = pulse(f, 3, 5, {.333333, .078008, .666667, .793431});
    const auto r = pulse(f, 5, 6, {.539423, .122927, .666667, 1});
    const float cx = .5 - .01 * p + .033 * q - .03 * r;
    const float cy = .5 - .018 * p - .026 * q + .054 * r;
    const float scale = 1 + .5 * pulse(f, 0, 6, {.69362195, -.021007233, .95, .2566782});
    ae::parallelPass(image_, first_, [&](float x, float y, std::size_t) {
      const ae::UV uv{.5f + (x / image_.width - cx) / scale,
                      .5f + (y / image_.height - cy) / scale};
      return uv.inside() ? ae::texture(image_, src, uv) : Color{};
    });
    const auto amount = int(150 * pulse(f, 5, 7, {.436575131, .000449893, .66666667, 1}));
    legacy::blur(image_, first_, second_, amount, 1, 145);
    const float dent = .4875 * pulse(f, 1, 7, {.74632899, .067966373, .966666667, .613341068});
    ae::parallelPass(image_, first_, [&](float x, float y, std::size_t) {
      const float u = x / image_.width - .5f, v = y / image_.height - .5f;
      float k = 1;
      for (int i = 0; i < 6; ++i) {
        const float a = 3.14159265f * u * k, b = 3.14159265f * v * k;
        const float cx = std::cos(a), cy = std::cos(b);
        const float s = 1 - dent * cx * cy;
        k -= (k * s - 1) / (s + dent * (a * std::sin(a) * cy + b * std::sin(b) * cx));
      }
      return ae::texture(image_, second_, {.5f + u * k, .5f + v * k});
    });
    legacy::straightZoom(image_, first_, dst, .5f, .5f, 8 * pulse(f, -1, 5.5), 10);
  }

  void incoming(Pixels src, Output dst, double f) {
    const float shift =
        .016 * (-1 + 2 * std::clamp((f - 9) / 2, 0., 1.) - std::clamp((f - 11) / 2, 0., 1.));
    ae::parallelPass(image_, first_, [&](float x, float y, std::size_t k) {
      auto c = readColor(src, k);
      c[0] = ae::texture(image_, src, {x / image_.width + shift, y / image_.height})[0];
      return c;
    });
    struct Key {
      double time, x, y;
      ae::Easing easing;
    };
    constexpr Key keys[] = {{6.5, 0, 0, {.333333, 0, .666667, .927796}},
                            {8, -.08559361, .08683228, {.333333, .120593, .666667, .912186}},
                            {11, .02242872, -.02498892, {.333333, .182112, .666667, .910802}},
                            {13, -.01204876, .01119581, {.333333, .193097, .666667, .830474}},
                            {15, .007313726, -.00306854, {.333333, .237959, .666667, .712852}},
                            {16.219727, -.001946, .00206844, {.340498, .699614, .666667, 1}},
                            {17, 0, 0, {}}};
    float dx = 0, dy = 0;
    for (unsigned i = 1; i < std::size(keys); ++i) {
      const auto& k = keys[i - 1];
      const auto& next = keys[i];
      if (f < next.time) {
        const double t = pulse(f, k.time, next.time, k.easing);
        dx = std::lerp(k.x, next.x, t);
        dy = std::lerp(k.y, next.y, t);
        break;
      }
    }
    const float size =
        .05 * (1 - pulse(f, 10.5, 19, {.521535791, .022613286, .407876813, .99720547}));
    std::array<legacy::Pose, 53> path;
    for (unsigned i = 0; i < path.size(); ++i) {
      const float t = 1.004f + .337f * (1 - i / 52.f);
      path[i] = legacy::pose(image_, .5f + t * dx, .5f + t * dy, 1 + t * size, 0);
    }
    legacy::expose(image_, first_, second_, path, .5f, .5f, false);
    const float exposure = std::exp2(.5 * (1 - pulse(f, 7, 12)) / 2.2);
    ae::parallelPass(image_, first_, [&](float, float, std::size_t k) {
      auto c = readColor(second_, k);
      for (int i = 0; i < 3; ++i) c[i] *= exposure;
      return c;
    });
    const float angle = 145 + 357 * pulse(f, 7, 9, {1. / 3, 0, 0, 1.00279227}) -
                        412 * pulse(f, 9, 10, {1. / 6, 0, .085277004, 1.000131494}) -
                        28 * pulse(f, 10, 12, {1. / 3, 0, 0, .96439856});
    const int strength = int(150 - 140 * pulse(f, 7, 9, {.15, .112426829, .834562225, .952875714}) -
                             10 * pulse(f, 9, 10) + 30 * (pulse(f, 10, 12) - pulse(f, 12, 14)) +
                             10 * (pulse(f, 14, 16) - pulse(f, 16, 18)));
    legacy::blur(image_, first_, second_, strength, 1, angle);
    const float scale =
        1.75 - .75 * pulse(f, 7, 21, {.027272727, .950273181, .025622038, .997689997});
    ae::parallelPass(image_, dst, [&](float x, float y, std::size_t) {
      return ae::texture(
          image_, second_,
          {.5f + (x / image_.width - .5f) / scale, .5f + (y / image_.height - .5f) / scale});
    });
  }

 public:
  ShakeRecede(std::size_t w, std::size_t h)
      : image_(w, h), first_(4 * w * h), second_(first_.size()) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double t = timeProgress(progress);
    if (t <= 1. / 3)
      outgoing(a, out, 21 * t);
    else
      incoming(b, out, 21 * t);
  }
};

}  // namespace qcut::transitions
