#pragma once

#include <stdexcept>
#include "ae-flip-tracks.hpp"
#include "ae-card-projection.hpp"
#include "ae-raster.hpp"
#include "rgba-sample.hpp"
#include "ae-panel-rotation.hpp"
#include "ae-shutter-projection.hpp"
#include "ae-blur.hpp"
#include "ae-fading-zoom.hpp"
#include "ae-archive.hpp"
#include "ae-grade-atlas.hpp"
#include "ae-optics.hpp"
#include "ae-gaussian.hpp"
#include "ae-blend.hpp"
#include "ae-circle-bokeh.hpp"

namespace qcut::transitions::ae {
class FlipRush {
  const Sampler image;

  std::vector<uint8_t> frame, gray, streak;
  CircleBokeh bokeh;
  std::vector<uint8_t> background, a, b, scratch, reduced;
  struct Plane {
    CardProjection projection;
    float x, y, sx, sy;

    UV at(float dx, float dy) const {
      float u, v;
      if (!projection.intersect(dx, dy, dx - x, dy - y, u, v)) return {-10000, -10000};
      return {.5f + u * sx, .5f + v * sy};
    }
  };

  static float key(const Track<1>& value, double t) { return value.at(t).value()[0]; }

  void project(const Sampler& s, Pixels source, Output dst, double t) {
    const float w = s.width, h = s.height;
    const auto p = flip::location.at(t).value(), r = flip::location.at(t - .033333).value();
    const auto q = flip::orientation.at(t).value(), o = flip::previousDirection(t - .033333);
    // The native uniform stays at zero throughout composition frame 36.
    const float border = t < 37. / 30 ? 0 : 1;
#ifdef QCUT_METAL_AE_MOTION
    ShutterProjection shutter;
    shutter.taps = 20;
    shutter.dither = .3f;
    shutter.border = border;
    const float distance = shutter.setLens(s, s, 39.6);
    const double aspect = double(s.width) / s.height;
    for (unsigned i = 0; i < shutter.frames.size(); ++i) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
      const float f = i / 5.f, g = (5 - i) / 5.f;
      const auto mix = [&](float newer, float older) { return older * f + newer * g; };
      const float x = mix(p[0], r[0]), y = mix(p[1], r[1]);
      const float scale = mix(key(flip::scale, t), key(flip::scale, t - .033333)) / 100;
      using Quaternion = panel::Rotation3D::Quaternion;
      const auto pose = Quaternion::axis({1, 0, 0}, mix(q[0], o[0])) *
                        Quaternion::axis({0, 1, 0}, -mix(q[1], o[1])) *
                        Quaternion::axis({0, 0, 1}, -mix(q[2], o[2]));
      const auto pitch = Quaternion::axis(pose.rotation().x, f * key(flip::pitch, t - .033333));
      const auto basis = (pitch * pose).rotation();
      const auto right = basis.x * scale * float(aspect), up = basis.y * scale;
      shutter.frames[i] = {{right.x, right.y, right.z}, {up.x, up.y, up.z},
                           {float((x / 640. - 1) * aspect), float(1 - y / 640.), -distance}};
    }
    if (shutter.metal(s, source, s, dst, background)) return;
#endif
    const auto at = [&](float f) {
      auto angle = [&](int k) { return float(std::lerp(q[k], o[k], double(f))) * radians; };
      const float scale = .01f * std::lerp(key(flip::scale, t), key(flip::scale, t - .033333), f);
      const float x = std::lerp(p[0], r[0], double(f)) / 1280 - .5;
      const float y = std::lerp(p[1], r[1], double(f)) / 1280 - .5;
      const float pitch = f * key(flip::pitch, t - .033333) * radians;
      return Plane{CardProjection(std::cos(angle(2)), std::sin(angle(2)), angle(1), angle(0),
                                  .5f * w / std::tan(19.8f * radians), pitch),
                   w * x, h * y, 1 / (w * scale), 1 / (h * scale)};
    };
    const std::array planes{at(0), at(.2f), at(.4f), at(.6f), at(.8f), at(1)};
    const RasterGrid grid(s);
    parallelPass(s, dst, [&](float x, float y, std::size_t i) {
      std::array<UV, 6> path;
      for (int k = 0; k < 6; ++k) path[k] = planes[k].at(x - w * .5f, y - h * .5f);
      const auto seed = grid.seed(std::size_t(x), std::size_t(y), false);
      const float seedY = seed.v * 13.517f;
      Color pixel{};
      for (int j = 0; j < 20; ++j) {
        // The exposure kernel scales V before multiplying by the tap index.
        const float noise = jitterFromSeed((j + seed.u) * 13.517f, j * seedY);
        const float phase = 5 * (j / 19.f + .015f * noise);
        const int lo = std::clamp(int(phase), 0, 4);
        const auto a = path[lo], b = path[lo + 1];
        const float u = a.u + (b.u - a.u) * (phase - lo);
        const float v = a.v + (b.v - a.v) * (phase - lo);
        if (u < -border || v < -border || u > 1 + border || v > 1 + border) continue;
        // Only the two tiles adjacent to the plane are visible.
        const auto reflect = [](float c) { return std::min(std::abs(c), 2 - c); };
        rgba::accumulateFiltered(s, source, reflect(u), reflect(v), pixel);
      }
      for (auto& c : pixel) c *= .05f;
      return normal(readColor(background, i), pixel);
    });
  }

  void bend(const Sampler& s, Pixels src, Output dst, float completion) {
    if (completion <= 0 || completion >= 1) {
      resampleViewport(image, src, s, dst);
      return;
    }
    const float pivot = 1.5f - 2 * completion;
    parallelPass(s, dst, [&](float x, float y, std::size_t) {
      const float u = x / s.width, v = y / s.height;
      const float d = u - pivot;
      if (std::abs(d) >= .5f) return texture(image, src, {u, v});
      const float height = std::abs(3 * d - 4 * d * d * d);
      if (height == 0 || 2 * std::abs(v - .5f) > height) return Color{};
      auto p = texture(image, src, {u, .5f + (v - .5f) / height});
      const bool light = v < .5f;
      const float range = std::hypot(d + (light ? -.1f : .1f), v - (light ? .15f : .85f));
      const float fade = 1 - smoothStep(0, .5f, range);
      const float feather = smoothStep(0, light ? .2f : .1f, std::abs(v - .5f));
      const float edge = smoothStep(0, .2f, .5f + (light ? -d : d));
      const float amount = .9f * fade * std::sqrt(feather * edge);
      for (int k = 0; k < 3; ++k) p[k] = std::lerp(p[k], light ? p[3] : 0.f, amount);
      return p;
    });
  }

  void stars(const Sampler& s, Pixels src, Output dst, float gain) {
    const Sampler low(std::max<size_t>(1, image.width / 4), std::max<size_t>(1, image.height / 4));
    gray.resize(4 * image.width * image.height);
    streak.resize(low.width * low.height * 4);
    parallelPass(image, gray, [&](float x, float y, std::size_t) {
      auto color = texture(s, src, {x / image.width, y / image.height});
      float l = .333f * (color[0] + color[1]) + .334f * color[2];
      const float k = smoothStep(145, 175, l);
      return Color{l * k, l * k, l * k, color[3] * k};
    });
    const float step = 5 * std::min(image.width, image.height) / 720.f;
    std::array<float, 13> weights{};
    float norm = 0;
    for (unsigned j = 0; j < weights.size(); ++j) {
      const float distance = j * (15.f / 48);
      weights[j] = std::exp(-.5f * distance * distance);
      norm += weights[j];
    }
    parallelPass(low, streak, [&](float x, float y, std::size_t) {
      const float cx = x * image.width / low.width, cy = y * image.height / low.height;
      const float center = image.sampleXY(gray, cx, cy)[0] / 255;
      Color screen{1, 1, 1, 1};
      struct Ray {
        float dx, dy;
        bool warm;
      };
      constexpr Ray rays[] = {{1, 0, false},          {-1, 0, true},         {0, -1.8f, false},
                              {0, 1.9f, true},        {.707f, .707f, true},  {-1.414f, 1.414f, false},
                              {.707f, -.707f, false}, {-.707f, -.707f, true}};
      for (auto ray : rays) {
        float sum = 0, alpha = 0;
        for (unsigned j = 0; j < weights.size(); ++j) {
          const float weight = weights[j];
          auto p = image.sampleXY(gray, cx + ray.dx * step * j, cy + ray.dy * step * j);
          sum += p[0] * weight;
          alpha += p[3] * weight;
        }
        const float v = sum / (255 * norm);
        const float z = std::min(std::pow(v, 2.2f), center);
        auto tone = [&](float dark, float middle) {
          return (z < .5f ? std::lerp(dark, middle, 2 * z) : std::lerp(middle, 255.f, 2 * z - 1)) / 255;
        };
        screen[0] *= 1 - v;
        screen[1] *= 1 - v * (ray.warm ? tone(235, 250) : tone(249, 241));
        screen[2] *= 1 - v * (ray.warm ? tone(143, 180) : tone(195, 144));
        screen[3] *= 1 - alpha / (255 * norm);
      }
      for (auto& c : screen) c = (1 - c) * 255;
      return screen;
    });
    parallelPass(s, dst, [&](float x, float y, std::size_t i) {
      auto color = readColor(src, i);
      auto light = texture(low, streak, {x / s.width, y / s.height});
      const float hi = std::max({light[0], light[1], light[2]});
      const float lo = std::min({light[0], light[1], light[2]});
      if (hi > lo) {
        const float saturation = std::min(1.2f, hi / (hi - lo));
        for (int k = 0; k < 3; ++k) light[k] = std::max(0.f, hi + (light[k] - hi) * saturation);
      }
      for (int k = 0; k < 4; k++) color[k] += (255 - color[k]) * gain * light[k] / 255;
      return color;
    });
  }

  void backing(const Sampler& s, Pixels src, Pixels lut, double t) {
    buildViewportGrade(s, b, lut, 0, key(flip::brightness, t));
    // The LUT is built at work resolution but applied before reducing the background.
    gray.resize(4 * image.width * image.height);
    parallelPass(image, gray, [&](float, float, std::size_t i) {
      return sampleViewportGrade(s, b, readColor(src, i));
    });
    resampleViewport(image, gray, s, a);
    const float amount = key(flip::softness, t);
    GaussianBlur::fullResolution(s, a, b, amount, scratch);
    const auto point = flip::shake.at(t).value();
    const float du = .5f - point[0] / 1280, dv = .5f - point[1] / 1280;
    parallelPass(s, background, [&](float x, float y, std::size_t) {
      return texture(s, b, {mirror(x / s.width + du), mirror(y / s.height + dv)});
    });
  }

 public:
  explicit FlipRush(const Sampler& size) : image(size) {}
  void render(MediaArchive& archive, MediaArchive::Texture& plate, Pixels first, Pixels second,
              Output out, double progress) {
    if (plate.size.width != 289 || plate.size.height != 374 || plate.frames.size() != 1)
      throw std::runtime_error("Flip Rush requires a single 289x374 brightness atlas");
    const Pixels lut = archive.fetch(plate, 0);
    const double t = progress * 1.433333;
    const double resolution = t < .25   ? 1
                              : t < .3  ? 1 - 6 * (t - .25)
                              : t < 1   ? .7
                              : t < 1.1 ? .7 + 3 * (t - 1)
                                        : 1;
    const Sampler s(std::max(1., image.width * resolution), std::max(1., image.height * resolution));
    const bool full = s.width == image.width && s.height == image.height;
    for (auto* v : {&a, &b, &background, &frame}) v->resize(4 * s.width * s.height);
    backing(s, first, lut, t);
    Pixels src = t < .666667 ? first : second;
    radialLensPass(s, a, key(flip::fov, t), true, scratch, {.5f, .5f}, LensAxis::Horizontal,
                   [&](UV uv) { return texture(image, src, uv); });
    // Only the straight zoom and the aperture resolve on the full canvas.
    reduced.resize(gray.size());
    resampleViewport(s, a, image, reduced);
    fadingZoom(image, reduced, gray, key(flip::straight, t) / 200, 1);
    bend(s, gray, a, key(flip::twist, t));
    fadingZoom(s, a, b, key(flip::falloff, t) / 200, .965f);
    bokeh.drawDisk(s, b, a, key(flip::disc, t), 1, .5f, 1, 0, scratch, reduced, &image);
    const float gain = key(flip::stars, t) / 100;
    if (gain > 0) stars(s, a, b, gain);
    Pixels lit = gain > 0 ? b : a;
    if (full) return project(s, lit, out, t);
    project(s, lit, frame, t);
    resampleViewport(s, frame, image, out);
  }
};
}  // namespace qcut::transitions::ae
