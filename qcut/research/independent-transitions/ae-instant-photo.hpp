#pragma once

#include "ae-blend.hpp"
#include "ae-blur.hpp"
#include "ae-brightness.hpp"
#include "ae-card-projection.hpp"
#include "ae-deep-glow.hpp"
#include "ae-gaussian.hpp"
#include "ae-keyframes.hpp"
#include "ae-light-grade.hpp"
#include "ae-motion.hpp"
#include "ae-vignette.hpp"
#include "ae-window.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::ae {
class InstantPhoto {
  using Buffer = std::vector<std::uint8_t>;
  Buffer held_, paper_, image_, back_, work_, spare_;
  DeepGlow glow_;
  double captured_ = -1, last_ = -1;

  struct Pose {
    float x, y, z, pitch, yaw, roll;

    Pose advance(Pose previous, float amount) const {
      const auto ahead = [=](float a, float b) { return a + amount * (a - b); };
      return {ahead(x, previous.x),         ahead(y, previous.y),     ahead(z, previous.z),
              ahead(pitch, previous.pitch), ahead(yaw, previous.yaw), ahead(roll, previous.roll)};
    }
  };

  struct Plane {
    CardProjection card;
    float x, y, depth, width, height;

    Plane(const Sampler& s, Pose p)
        : card(std::cos(p.roll * radians), std::sin(p.roll * radians), p.yaw * radians, p.pitch * radians,
               .5f * s.width / std::tan(19.8f * radians)),
          x(p.x * s.width),
          y(p.y * s.height),
          depth(1 + 2 * std::tan(19.8f * radians) * (4.f / 3) * p.z),
          width(s.width),
          height(s.height) {}

    UV at(float dx, float dy) const {
      float u, v;
      if (!card.intersect(dx, dy, dx * depth - x, dy * depth - y, u, v)) return {-100, -100};
      u = .5f + u / width;
      v = .5f + v / height;
      undoLocalPadding(u, v);
      return {u, v};
    }
  };

  static float ramp(double t, double left, double right, Easing curve) {
    if (t <= left) return 0;
    if (t >= right) return 1;
    return curve.sample((t - left) / (right - left));
  }

  // Straight 3D keys also go through the exporter's arc-length table.
  static MotionPath<3, true> straight(Point<3> from, Point<3> to) {
    return {from, from, to, to};
  }

  static Point<3> position(double t) {
    constexpr Point<3> initial{.5, .5, 0}, close{.5, .5, -.25};
    constexpr Point<3> held{.5, 940. / 1440, 2300. / 1440};
    constexpr Point<3> away{-1618. / 1080, -324. / 1440, 1574. / 1440};
    static const auto zoom = straight(initial, close);
    static const auto fall = straight(close, held);
    static const auto depart = straight(held, away);
    if (t <= 6) return zoom.sample(ramp(t, 0, 6, {.52, .074, .67, .963}));
    if (t <= 14) return fall.sample(ramp(t, 6, 14, {.34, 0, .5, 1}));
    if (t <= 15) return held;
    return depart.sample(ramp(t, 15, 28, {1, 0, .999, 1}));
  }

  // Position Z uses a 1440-unit canvas, with the lens defined on its 1080-unit width.
  static Pose shot(double t) {
    const auto point = position(t);
    const float tilt = ramp(t, 15, 28, {.6, 0, .999, 1});
    const float spin = ramp(t, 15, 28, {.47, 0, .999, 1});
    const float end = std::clamp(t - 28., 0., 1.);
    return {
        float(point[0] - .5) - 2.569445f * end,
        float(.5 - point[1]) + 1.08680556f * end,
        float(point[2]) - .77430556f * end,
        9 * ramp(t, 0, 4, {.3, 0, .83, 1}) - 41 * ramp(t, 4, 14, {.3, 0, .51, 1}) - 43 * tilt - 10 * end,
        18 * ramp(t, 0, 14, {.57, 0, .86, 1}) + 7 * tilt + 1.5f * end,
        -10 * ramp(t, 0, 14, {.421101892, 0, .849206025, 1}) + 83.630464f * spin + 11.369536f * end};
  }

  void photograph(const Sampler& s, Pixels a, double t, double previous) {
    // The camera changes capture rate during the flash. Hold only across adjacent rendered ticks.
    const double fps = 30 - 29.99 * ramp(t, 8, 9, {1. / 6, 1. / 6, 5. / 6, 5. / 6});
    if (held_.size() != a.size() || t <= last_ || previous != last_ || (t - captured_) * fps >= 30) {
      held_.assign(a.begin(), a.end());
      captured_ = t;
    }
    last_ = t;
    const float tone = std::clamp((t - 8) / 5, 0., 1.);
    const float inset = ramp(t, 8, 13, {.001, 0, .5, 1});
    if (tone == 0) {
      paper_ = held_;
      return;
    }
    std::array<float, 256> contrast;
    for (unsigned i = 0; i < contrast.size(); ++i)
      contrast[i] = 255 * LightGrade::adjust(i / 255.f, 1 + .3f * tone, .35f);
    parallelPass(s, image_, [&](float, float, size_t i) {
      auto p = readColor(held_, i);
      const float gray = p[0] * .20854f + p[1] * .702086f + p[2] * .089374f;
      for (int c = 0; c < 3; ++c) {
        float v = std::nearbyint(std::lerp(p[c], gray, .4f * tone));
        p[c] = contrast[static_cast<unsigned>(v)];
      }
      return p;
    });
    Vignette{{}, .6f, 0, .72f}.apply(s, image_, work_, .66f * tone);
    const WindowMask border(s, 9);
    parallelPass(s, paper_, [&](float x, float y, size_t i) {
      const float dx = std::abs(x / s.width - .5f), dy = std::abs(y / s.height - .5f + inset * 76 / 1440);
      const bool margin = dx > .5f - .03f * inset || dy > .5f - .09f * inset;
      return border.apply(x, y, margin ? Color{233, 233, 233, 255} : readColor(work_, i));
    });
  }

  void background(const Sampler& s, Pixels b, double t) {
    const float fade = 1 - ramp(t, 14, 29, {.73, 0, .66, 1});
    const float turn = 1 - ramp(t, 7, 29, {.81, 0, .66, 1});
    static const auto approach = straight({540, 788, 400}, {540, 720, 0});
    const auto point = approach.sample(ramp(t, 14, 29, {.63, 0, .66, 1}));
    const WindowMask border(s, 22 * fade);
    parallelPass(s, back_, [&](float x, float y, size_t i) {
      return border.apply(x, y, readColor(b, i));
    });
    adjustBrightness(s, back_, image_, -.66f * fade);
    Plane plane(s, {0, float((point[1] - 720) / 1440), float(point[2] / 1440),
                    28 * turn, 15 * turn, 6 * turn});
    parallelPass(s, back_, [&](float x, float y, size_t) {
      auto uv = plane.at(x - s.width * .5f, y - s.height * .5f);
      return uv.inside() ? samplePlate(s, image_, uv) : Color{};
    });
    const float amount = std::clamp(29. - t, 0., 15.);
    if (amount > 0) {
      GaussianBlur blur(s, amount);
      blur.filter(s, back_, image_, work_, spare_, amount, 1, .3545263f, 0, false, true);
      std::swap(back_, image_);
    }
  }

 public:
  void draw(const Sampler& s, Pixels a, Pixels b, Output out, double time, double previous) {
    // Shutter velocity is one authored tick, independent of output frame rate.
    const double t = time * 30;
    if (t >= 29) {
      std::copy(b.begin(), b.end(), out.begin());
      last_ = -1;
      return;
    }
    for (auto* buf : {&paper_, &image_, &back_, &work_, &spare_}) buf->resize(a.size());
    background(s, b, t);
    photograph(s, a, t, previous * 30);
    const RasterGrid grid(s);
    Shutter shutter;
    shutter.taps = 10;
    auto now = shot(t), past = shot(t - 1);
    const auto at = [&](int i) { return Plane(s, now.advance(past, .66f * i / 5)); };
    std::array<Plane, 6> planes{at(0), at(1), at(2), at(3), at(4), at(5)};
    parallelPass(s, image_, [&](float x, float y, size_t i) {
      const auto seed = grid.seed(std::size_t(x), std::size_t(y), true);
      std::array<UV, 6> path;
      // Mix bottom-up UVs before testing the closed edge. Flipping after the
      // interpolation can exclude a tap that rounds onto the upper boundary.
      for (int j = 0; j < 6; ++j) {
        path[j] = planes[j].at(x - .5f * s.width, y - .5f * s.height);
        path[j].v = 1 - path[j].v;
      }
      Color sum{};
      for (unsigned j = 0; j < shutter.taps; ++j) {
        const float a = shutter.phase(seed, j);
        const int k = std::clamp(int(a), 0, 4);
        UV uv{std::lerp(path[k].u, path[k + 1].u, a - k), std::lerp(path[k].v, path[k + 1].v, a - k)};
        if (uv.inside()) accumulate(sum, rgba8::texel(texture(s, paper_, {uv.u, 1 - uv.v})));
      }
      for (auto& c : sum) c *= 1.f / shutter.taps;
      return normal(readColor(back_, i), quantize(sum));
    });
    const float exposure = 1.3f * (ramp(t, 7, 8, {.001, 0, .8, .21}) - ramp(t, 8, 15, {.001, 0, .34, .65}));
    glow_.apply(s, image_, out, exposure, .4431579f, 0, 500);
  }
};
}  // namespace qcut::transitions::ae
