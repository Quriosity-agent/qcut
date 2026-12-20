#pragma once

#include "ae-archive.hpp"
#include "ae-keyframes.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

struct MediaLayer {
  std::string source, matte, crop, curve, clock;
  int texture, loop;
  double start, stop, fadeStart, fadeEnd, from, to, fps, offset, span;
  float scale, minAspect, shift;
  int stretch, mirror;
  std::array<double, 3> times{}, zoom{};

  static MediaLayer parse(MediaArchive& archive, int textures) {
    MediaLayer p{};
    archive.record(p.source, p.matte, p.texture, p.crop, p.scale, p.start, p.stop,
                   p.fadeStart, p.fadeEnd, p.from, p.to, p.curve, p.fps, p.clock, p.offset, p.span, p.loop);
    archive.record(p.minAspect, p.shift, p.stretch, p.mirror, p.times[0], p.zoom[0],
                   p.times[1], p.zoom[1], p.times[2], p.zoom[2]);
    checkMedia(p.minAspect >= 0 && p.minAspect <= 100 && p.shift >= -2 && p.shift <= 2 &&
               (p.stretch == 0 || p.stretch == 1) && (p.mirror == 0 || p.mirror == 1) &&
               p.times[0] >= 0 && p.times[2] <= 60 && std::is_sorted(p.times.begin(), p.times.end()));
    for (double value : p.zoom) checkMedia(value >= .01 && value <= 100);
    const auto oneOf = [](const std::string& value, std::initializer_list<std::string_view> options) {
      return std::find(options.begin(), options.end(), value) != options.end();
    };
    checkMedia(oneOf(p.source, {"A", "B", "image"}) &&
               oneOf(p.matte, {"none", "alpha", "luma", "inverse-alpha", "inverse-luma"}) &&
               oneOf(p.crop, {"stretch", "cover"}) &&
               oneOf(p.curve, {"linear", "ease"}) && oneOf(p.clock, {"round", "video"}));
    checkMedia(p.texture >= -1 && p.texture < textures &&
               !(p.source == "image" && p.matte != "none") &&
               ((p.texture >= 0) == (p.source == "image" || p.matte != "none")));
    checkMedia(p.start >= 0 && p.stop >= p.start && p.stop <= 60 &&
               p.fadeStart >= 0 && p.fadeEnd >= p.fadeStart && p.fadeEnd <= 60 &&
               p.from >= 0 && p.from <= 1 && p.to >= 0 && p.to <= 1 &&
               p.fps > 0 && p.fps <= 240 && p.offset >= 0 && p.offset <= 60 &&
               p.span > 0 && p.span <= 60 && p.scale >= .01f && p.scale <= 100 &&
               (p.loop == 0 || p.loop == 1));
    return p;
  }

  static constexpr Easing linear{.166666667, .166666667, .833333333, .833333333};

  static double ramp(double at, double begin, double end, Easing shape) {
    if (at < begin) return 0;
    if (at >= end) return 1;
    return shape.sample((at - begin) / (end - begin));
  }

  float opacity(double at) const {
    if (at < start || at >= stop) return 0;
    const auto easing = curve == "linear" ? linear : Easing{.33, 0, .67, 1};
    return float(std::lerp(from, to, ramp(at, fadeStart, fadeEnd, easing)));
  }

  int frame(double at, int count) const {
    const double time = span * ramp(at, offset, offset + span, linear);
    int index = int(std::floor(time * fps + .5));
    // Video playback holds the penultimate decoded plate even on a direct seek.
    if (clock == "video") return std::clamp(index - 1, 0, std::max(0, count - 2));
    return loop ? index % count : std::min(index, count - 1);
  }
};

struct LayerMapping {
  float sx, sy, dy;
  bool mirror;

  LayerMapping(const MediaLayer& layer, const Sampler& output, const Sampler& texture, double at) {
    const float aspect = float(output.width) / output.height;
    const float ratio = aspect * texture.height / texture.width;
    const bool wide = aspect >= layer.minAspect;
    const bool stretch = layer.crop == "stretch" || (wide && layer.stretch);
    mirror = wide && layer.mirror;
    float scale = layer.scale;
    if (wide) {
      constexpr Easing ease{1./3, 0, 2./3, 1};
      const auto& keys = layer.times;
      const auto& zoom = layer.zoom;
      const int lo = at < keys[1] ? 0 : 1;
      scale *= std::lerp(zoom[lo], zoom[lo + 1],
                         MediaLayer::ramp(at, keys[lo], keys[lo + 1], ease));
    }
    sx = (stretch ? 1 : std::min(1.f, ratio)) / scale;
    sy = (stretch ? 1 : std::min(1.f, 1 / ratio)) / scale;
    dy = wide ? layer.shift : 0;
  }

  UV map(float u, float v) const {
    u = .5f + (u - .5f) * sx;
    v = .5f + (v - .5f + dy) * sy;
    return mirror ? UV{ae::mirror(u), ae::mirror(v)} : UV{u, v};
  }
};

}  // namespace qcut::transitions::ae
