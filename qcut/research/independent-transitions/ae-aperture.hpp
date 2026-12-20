#pragma once

#include "ae-keyframes.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

struct ApertureSettings {
  float alpha = 1, radius = 0, exposure = 1, region = 0;
  float pixelX = 0, pixelY = 0;
  unsigned interior = 0, count = 0;
  float scale[6]{}, shift[6]{};
  unsigned motion = 0, uniform = 1;
};

struct Aperture {
  ApertureSettings settings;
  std::vector<UV> points;
  std::size_t width = 0, height = 0;

  enum class Shape { Circle, Hexagon, LegacySquare, Vertical };

  void configure(const Sampler& image, double sample, double quality,
                 float region, Shape shape, double angle = 0) {
    points.clear();
    settings.count = settings.interior = 0;
    const double size = sample / 79, power = std::pow(size, .35);
    const double ratio = 1 - (.7 - .1 * quality) * power;
    width = std::max<std::size_t>(1, std::size_t(image.width * ratio));
    height = std::max<std::size_t>(1, std::size_t(image.height * ratio));
    auto& p = settings;
    const float unit = std::min(image.width, image.height) / 720.f;
    p.pixelX = unit / image.width;
    p.pixelY = unit / image.height;
    p.radius = float(15.4 * power);
    if (power < .01) return;
    p.region = region;
    const bool circle = shape == Shape::Circle;
    const bool vertical = shape == Shape::Vertical;
    const bool legacy = shape == Shape::LegacySquare || vertical;
    // Legacy square exports use fractional angular spacing, four vertices,
    // and one more edge from the repeated first vertex to the origin.
    const double sides = legacy ? 4.06 : 6;
    const int vertices = circle ? 0 : int(sides);
    const int edges = vertices + int(legacy);
    const float stride = float((2 - power * 1.5) * (2 - quality));
    const float qualityScale = float(.5 + std::min(.5, quality * .75));
    std::array<UV, 7> vertex{};
    for (int k = 0; k < vertices; ++k) {
      const double theta = (angle - k * 360 / sides) * 3.141592653589793 / 180.;
      vertex[k] = {vertical ? 0.f : float(11 * std::sin(theta)), float(11 * std::cos(theta))};
    }
    vertex[vertices] = vertex[0];
    const auto inside = [&](float x, float y) {
      if (circle) return x * x + y * y <= 121;
      for (int k = 0; k < edges; ++k) {
        const auto a = vertex[k], b = vertex[k + 1];
        if ((x - a.u) * (b.v - a.v) > (y - a.v) * (b.u - a.u)) return false;
      }
      return true;
    };
    const auto add = [&](float x, float y) {
      const float zoom = float(size * 5.25);
      points.push_back({-x * zoom * p.pixelX, y * zoom * p.pixelY});
    };
    const double base = circle ? .6 : .65;
    const float grid = std::max(5.f, float((12 / stride) * (base + (1 - base) * quality)));
    if (power >= .3) {
      for (int i = 0; i <= grid; ++i) {
        for (int j = 0; j <= grid; ++j) {
          const float x = 22 * (i / grid) - 11, y = 22 * (j / grid) - 11;
          if (inside(x, y)) add(x, y);
        }
      }
    }
    p.interior = unsigned(points.size());
    if (circle) {
      const float count = std::max(15.f, 34 / stride * qualityScale);
      for (int k = 1; k <= count + 1; ++k) {
        const float phase = k * 6.28f / count;
        add(11 * std::cos(phase), 11 * std::sin(phase));
      }
    }
    for (int k = 0; k < edges; ++k) {
      const auto a = vertex[k], b = vertex[k + 1];
      const float length = std::max(3.f, std::hypot(b.u - a.u, b.v - a.v) / 1.5f * qualityScale);
      for (int i = 0; i * stride <= length; ++i) {
        const float f = i * stride / length;
        add(std::lerp(a.u, b.u, f), std::lerp(a.v, b.v, f));
      }
    }
    p.count = unsigned(points.size());
  }
};

inline Aperture apertureAt(std::string_view id, const Sampler& image, double progress) {
  constexpr Easing linear{.166666667, .166666667, .833333333, .833333333};
  const bool glow = id == "glow-zoom", star = id == "star-zoom", vertical = id == "vertical-stretch";
  const double time = std::round(progress * 1e6) / 1e6 * ((glow ? 1.633333 : 1.) - .00001);
  Aperture effect;
  auto& p = effect.settings;
  if (star) {
    constexpr Easing smooth{.33333333, 0, .66666667, 1};
    static const Track<1> fade{{0, .4, {1}, {0}, linear}};
    static const Track<1> blur{{0, .5, {0}, {35}, smooth}, {.5, .833333, {35}, {0}, smooth}};
    p.alpha = float(fade.at(time).value()[0]);
    effect.configure(image, blur.at(time).value()[0], .5, 0, Aperture::Shape::Hexagon);
    return effect;
  }
  const bool incoming = time >= .5;
  p.alpha = incoming ? 0 : 1;
  static const Track<1> zoom{{0, .5, {0}, {25}, {1, -1.32e-7, .9999, 1}},
                             {.5, 1, {25}, {0}, {.0001, 0, 0, .999999298}}};
  static const Track<1> blur{{0, .5, {0}, {80}, {1, -4.1e-8, .9999, 1}},
                             {.5, 1, {80}, {0}, {.0001, 0, 0, .999999781}}};
  static const Track<1> angle{{0, 1, {120}, {0}, linear}};
  if (glow) {
    effect.configure(image, zoom.at(time).value()[0], .7, .84f, Aperture::Shape::Circle);
  } else if (vertical) {
    effect.configure(image, blur.at(time).value()[0], .71, 1, Aperture::Shape::Vertical, 120);
  } else {
    effect.configure(image, blur.at(time).value()[0], .490794, 1,
                     Aperture::Shape::LegacySquare, angle.at(time).value()[0]);
  }
  static const Track<1> light{{0, .5, {0}, {1}, {.925779009, 1.04e-7, .9999, 1}},
                              {.5, 1, {1}, {0}, {.0001, 0, .282513579, 1.000000105}}};
  p.exposure = float(std::exp2((glow ? .6 : vertical ? .8 : .5) * light.at(time).value()[0] / 2.2));
  if (glow && time >= 1) return effect;
  static const Track<1> zoomReturn{
      {.5, .733333, {1.3}, {1.02265079}, {.042857143, .09515938, .17879953, .814973668}},
      {.733333, 1, {1.02265079}, {1}, {.344425819, .878330455, .736905518, .968661704}}};
  static const Track<1> grow{{0, .5, {0}, {1}, {1, 0, .9999, 1}}};
  static const Track<1> settle{{.5, 1, {.8}, {1}, {.05, 0, 0, 1}}};
  static const Track<1> recovery{{.466667, 1, {.8}, {1}, {.05, 0, 0, 1}}};
  static const Track<1> lift{{.466667, 1, {.29010416666667}, {.5}, {.0001, 0, 0, 1}}};
  const auto scale = [&](double t) {
    if (!incoming) return float(1 + (glow ? -.2 : .2) * grow.at(t).value()[0]);
    return float((glow ? zoomReturn : vertical ? recovery : settle).at(t).value()[0]);
  };
  const auto shift = [&](double t) {
    if (!vertical) return 0.f;
    if (incoming) return float(lift.at(t).value()[0]) - .5f;
    return float(.5 + .19895833333333 * grow.at(t).value()[0]) - .5f;
  };
  // The authored previous-pose offset is independent of output frame rate.
  const double prior = time - 1. / 30;
  const float lastScale = scale(prior), nextScale = scale(time);
  const float lastShift = shift(prior), nextShift = shift(time);
  p.motion = 1;
  p.uniform = !vertical;
  for (unsigned k = 0; k < 6; ++k) {
    const double w = .75 + k * (vertical && incoming ? .05 : .1);
    p.scale[k] = float(1 - w) * lastScale + float(w) * nextScale;
    p.shift[k] = float(1 - w) * lastShift + float(w) * nextShift;
  }
  return effect;
}

#ifdef QCUT_METAL_APERTURE
bool renderApertureMetal(const Sampler& image, Pixels a, Pixels b, Output out, const Aperture& params);
#endif

}  // namespace qcut::transitions::ae
