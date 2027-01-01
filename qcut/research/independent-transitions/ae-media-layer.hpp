#pragma once

#include "ae-animated-window.hpp"
#include "ae-adaptive-pan.hpp"
#include "ae-archive.hpp"
#include "ae-keyframes.hpp"
#include "ae-layer-filter.hpp"
#include "ae-blend.hpp"
#include "ae-transform.hpp"
#include "ae-video-seek.hpp"

namespace qcut::transitions::ae {

struct AspectVariant {
  float minAspect, shiftX, shiftY, scale;
  int rotation;
};

struct PlateMotion {
  AnimatedValue scale, angle, saturation, offsetX;
  PanTrack panX, panY;
  float x, y;
  float width = 1, height = 1;
  bool clamp = false;
};

struct MediaLayer {
  std::optional<PlateMotion> motion;
  LayerFilter filter;
  std::optional<VideoSeek> video;
  std::vector<AspectVariant> variants;
  BlendMode blend = BlendMode::Normal;
  float postScale = 1, unmultUpper = 0;
  float minVisible = 0, maxVisible = 65536;
  std::string source, matte, crop, curve, clock;
  int texture, loop;
  double start, stop, fadeStart, fadeEnd, from, to, fps, offset, span;
  float scale, minAspect, shift;
  int stretch, mirror;
  std::array<double, 3> times{}, zoom{};
  bool projectedSequence = false;

  bool plainOverlay() const {
    return source == "image" && blend == BlendMode::Normal &&
           filter.kind == LayerFilter::Kind::None && postScale == 1 && unmultUpper == 0;
  }

  bool frameOverlay() const {
    return projectedSequence || (crop == "frame" && plainOverlay());
  }

  bool unadjustedFrame() const {
    return variants.empty() && scale == 1 && shift == 0 && !mirror &&
           zoom == std::array<double, 3>{1, 1, 1};
  }

  bool fullFrameImage() const {
    return crop == "stretch" && !motion && !video && plainOverlay() &&
           unadjustedFrame() && from == 1 && to == 1;
  }

  bool cameraOverlay(double time) const {
    if (projectedSequence) return true;
    return frameOverlay() && unadjustedFrame() && motion && !motion->clamp &&
           motion->x == .5f && motion->y == .5f && motion->offsetX.at(time) == 0 &&
           motion->saturation.at(time) == 0;
  }

  static MediaLayer parse(MediaArchive& archive, int textures) {
    MediaLayer p{};
    archive.record(p.source, p.matte, p.texture, p.crop, p.scale, p.start, p.stop,
                   p.fadeStart, p.fadeEnd, p.from, p.to, p.curve, p.fps, p.clock, p.offset, p.span, p.loop);
    archive.record(p.minAspect, p.shift, p.stretch, p.mirror, p.times[0], p.zoom[0],
                   p.times[1], p.zoom[1], p.times[2], p.zoom[2]);
    if (p.clock == "video-seek" || p.clock == "video-pts") {
      checkMedia(p.texture >= 0);
      p.video.emplace().read(archive);
      if (p.clock == "video-pts") p.video->readSeekTable(archive);
      p.clock = "video";
    }
    const bool offsets = p.source == "offset-pan";
    if (p.source == "motion" || p.source == "pan" || offsets) {
      const bool pan = p.source != "motion";
      checkMedia(!offsets || p.crop == "fit-adaptive");
      checkMedia(p.texture >= 0);
      archive.record(p.source);
      auto& motion = p.motion.emplace();
      archive.record(motion.x, motion.y);
      checkMedia(std::abs(motion.x) <= 8 && std::abs(motion.y) <= 8);
      motion.scale.read(archive, 0, 100);
      checkMedia(motion.scale.animated() || motion.scale.value(0) >= .01);
      motion.offsetX.read(archive, -16, 16);
      motion.angle.read(archive, -36000, 36000);
      motion.saturation.read(archive, -1, 1);
      if (p.crop == "canvas" || p.crop == "frame") {
        archive.record(motion.width, motion.height);
        checkMedia(motion.width >= .001f && motion.width <= 32 &&
                   motion.height >= .001f && motion.height <= 32);
      }
      if (pan) {
        archive.record(motion.clamp);
        const bool legacy = !offsets && p.crop == "fit-adaptive" &&
                            archive.preset() == "ae-swipe-open" &&
                            archive.version() == "10dba108ec7358e5da62b4983cbb6ead";
        motion.panX.read(archive, offsets, legacy);
        motion.panY.read(archive, offsets, legacy);
      }
    }
    if (p.source == "filtered") p.filter.parse(archive, p.source);
    if (p.source == "extended") {
      std::string blend;
      int count;
      archive.record(p.source, blend, p.postScale, p.unmultUpper, p.minVisible, p.maxVisible, count);
      p.blend = parseBlend(blend);
      checkMedia(p.minVisible >= 0 && p.minVisible < p.maxVisible && p.maxVisible <= 65536 &&
                 (p.unmultUpper == 0 || (p.source == "image" && p.unmultUpper >= .001f &&
                                         p.unmultUpper <= 1)) &&
                 (p.texture >= 0 || (p.postScale == 1 && count == 0)) &&
                 p.postScale >= .01f && p.postScale <= 100 &&
                 (p.source == "image" || p.blend == BlendMode::Normal) && count >= 0 && count <= 8);
      for (int i = 0; i < count; ++i) {
        AspectVariant v{};
        archive.record(v.minAspect, v.shiftX, v.shiftY, v.scale, v.rotation);
        checkMedia(v.minAspect >= 0 && v.minAspect <= 100 &&
                   (p.variants.empty() || v.minAspect > p.variants.back().minAspect) &&
                   std::abs(v.shiftX) <= 2 && std::abs(v.shiftY) <= 2 &&
                   v.scale >= .01f && v.scale <= 100 && v.rotation >= 0 &&
                   v.rotation <= 270 && v.rotation % 90 == 0);
        p.variants.push_back(v);
      }
    }
    checkMedia(p.minAspect >= 0 && p.minAspect <= 100 && p.shift >= -2 && p.shift <= 2 &&
               (p.stretch == 0 || p.stretch == 1) && (p.mirror == 0 || p.mirror == 1) &&
               p.times[0] >= 0 && p.times[2] <= 60 && std::is_sorted(p.times.begin(), p.times.end()));
    for (double value : p.zoom) checkMedia(value >= .01 && value <= 100);
    const auto oneOf = [](const std::string& value, std::initializer_list<std::string_view> options) {
      return std::find(options.begin(), options.end(), value) != options.end();
    };
    checkMedia(oneOf(p.source, {"A", "B", "image", "composite"}) &&
               oneOf(p.matte, {"none", "alpha", "luma", "inverse-alpha", "inverse-luma"}) &&
               (oneOf(p.crop, {"stretch", "cover", "cover-repeat", "cover-clip", "fit", "fit-top", "fit-adaptive", "height"}) ||
                (p.crop == "split" && p.source == "image") ||
                ((p.crop == "canvas" || p.crop == "frame") && p.motion && p.source == "image")) &&
               oneOf(p.curve, {"linear", "ease"}) && oneOf(p.clock, {"round", "floor", "linear-floor", "video", "video-last"}));
    if (p.filter.kind == LayerFilter::Kind::Sharpen)
      checkMedia(p.texture >= 0 && p.postScale == 1 &&
                 (p.matte.ends_with("luma") || (p.source == "image" && p.filter.count == 0)));
    if (p.filter.kind != LayerFilter::Kind::None && p.filter.kind != LayerFilter::Kind::Sharpen)
      checkMedia(p.texture == -1);
    checkMedia((p.source == "composite") == p.filter.compositeOnly());
    if (p.source == "composite") checkMedia(p.from == 1 && p.to == 1);
    checkMedia(p.texture >= -1 && p.texture < textures &&
               !(p.source == "image" && p.matte != "none") &&
               ((p.texture >= 0) == (p.source == "image" || p.matte != "none")));
    checkMedia(p.start >= 0 && p.stop >= p.start && p.stop <= 60 &&
               p.fadeStart >= 0 && p.fadeEnd >= p.fadeStart && p.fadeEnd <= 60 &&
               p.from >= 0 && p.from <= 1 && p.to >= 0 && p.to <= 1 &&
               p.fps > 0 && p.fps <= 240 && p.offset >= 0 && p.offset <= 60 &&
               p.span > 0 && p.span <= 60 && p.scale >= .01f && p.scale <= 100 &&
               (p.loop == 0 || p.loop == 1));
    // Early rectangle matte packs used the default two-second track for both planes.
    if (archive.preset() == "ae-rectangle-spread" && textures == 1 && p.texture == 0 &&
        p.clock == "round" && p.fps == 24 && p.span == 2 && p.offset == 0 && !p.loop)
      p.span = 202. / 30;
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
    // Direct sequence seeks skip the quantized inverse easing of layer tracks.
    const bool direct = clock == "linear-floor";
    const double time = direct ? std::clamp(at - offset, 0., span)
                               : span * ramp(at, offset, offset + span, linear);
    if (video) return video->frame(at, time, fps, count, loop);
    const double bias = direct ? 1e-9 : (clock == "floor" ? 0. : .5);
    int index = int(std::floor(time * fps + bias));
    // Some movie clocks can reach the last plate. Others hold the preceding one even on a seek.
    if (clock == "video" || clock == "video-last") {
      const int last = count - (clock == "video-last" ? 1 : 2);
      return std::clamp(index - 1, 0, std::max(0, last));
    }
    return loop ? index % count : std::min(index, count - 1);
  }
};

struct LayerMapping {
  float sx, sy, dy, dx = 0;
  int rotation = 0;
  bool mirror, repeat, split, clamp = false;
  float sourceX = .5f, sourceY = .5f, offsetX = 0;
  float cosine = 1, sine = 0, rotateX = 0, rotateY = 0, saturation = 0;
  float padX = 0, padY = 0;

  LayerMapping(const MediaLayer& layer, const Sampler& output, const Sampler& texture, double at) {
    const float aspect = float(output.width) / output.height;
    AspectVariant geometry{0, 0, 0, 1, 0};
    for (const auto& candidate : layer.variants) {
      if (candidate.minAspect > aspect) break;
      geometry = candidate;
    }
    rotation = geometry.rotation;
    split = layer.crop == "split";
    const float ratio = aspect * texture.height / texture.width * (split ? 2 : 1);
    const bool wide = aspect >= layer.minAspect;
    const bool stretch = layer.crop == "stretch" || (wide && layer.stretch);
    mirror = wide && layer.mirror;
    repeat = layer.crop == "cover-repeat";
    float scale = layer.scale * geometry.scale;
    if (wide) {
      constexpr Easing ease{1./3, 0, 2./3, 1};
      const auto& keys = layer.times;
      const auto& zoom = layer.zoom;
      const int lo = at < keys[1] ? 0 : 1;
      scale *= std::lerp(zoom[lo], zoom[lo + 1],
                         MediaLayer::ramp(at, keys[lo], keys[lo + 1], ease));
    }
    if (layer.motion) {
      scale *= layer.motion->scale.at(at);
      const float r = layer.motion->angle.at(at) * radians;
      cosine = std::cos(r);
      sine = std::sin(r);
      rotateX = sine / aspect;
      rotateY = -sine * aspect;
      saturation = layer.motion->saturation.at(at);
      offsetX = layer.motion->offsetX.at(at);
    }
    if (layer.crop == "fit-adaptive") scale *= .5f * (1 + std::max(aspect, 1.f / aspect));
    const float pivotScale = scale;
    if ((layer.crop == "fit" || layer.crop == "fit-top" || layer.crop == "fit-adaptive") && !stretch) scale *= std::min(ratio, 1 / ratio);
    sx = (stretch ? 1 : std::min(1.f, ratio)) / scale;
    sy = (stretch ? 1 : std::min(1.f, 1 / ratio)) / scale;
    if (layer.crop == "height") {
      sx = ratio / scale;
      sy = 1 / scale;
    }
    if (layer.crop == "frame") {
      sx = 1 / (scale * layer.motion->width);
      sy = 1 / (scale * layer.motion->height);
    }
    if (layer.crop == "frame" || layer.projectedSequence) {
      // The two triangles expand by 1e-5 camera units over a span of ten tiles.
      constexpr float pad = 1e-5f / 20;
      padX = pad * sx / aspect;
      padY = pad * sy;
    }
    if (layer.crop == "canvas") {
      // Canvas coordinates use the composition height on both axes.
      sx = aspect / (scale * layer.motion->width);
      sy = 1 / (scale * layer.motion->height);
    }
    // The rotation is in output pixels, after the center crop.
    if (rotation == 90 || rotation == 270) {
      const float original = sx;
      sx = sy * aspect;
      sy = original / aspect;
    }
    if (layer.motion) {
      // Pivot coordinates live on the unscaled, cropped plate.
      sourceX += (layer.motion->x - .5f) * sx * pivotScale;
      sourceY += (layer.motion->y - .5f) * sy * pivotScale;
    }
    // Top-aligned plates keep the top edge fixed as the output grows taller.
    if (layer.crop == "fit-top") sourceY += .5f * (sy - 1);
    dx = geometry.shiftX;
    dy = (wide ? layer.shift : 0) + geometry.shiftY;
    if (layer.motion) {
      clamp = layer.motion->clamp;
      dx -= layer.motion->panX.at(at);
      dy -= layer.motion->panY.at(at);
      if (layer.crop == "canvas") dx /= aspect;
    }
  }

  UV map(float u, float v) const {
    const float x = u - .5f + dx, y = v - .5f + dy;
    u = sourceX + (cosine * x + rotateX * y) * sx;
    v = sourceY + (cosine * y + rotateY * x) * sy;
    if (padX != 0) {
      // Invert the expansion about the vertex opposite the shared diagonal.
      const float anchor = u <= v ? -4.5f : 5.5f;
      const float a = u - anchor, b = v + anchor - 1;
      u -= padX * (cosine * a + sine * b);
      v -= padY * (cosine * b - sine * a);
    }
    UV uv{u, v};
    if (rotation == 90) uv = {v, 1 - u};
    if (rotation == 180) uv = {1 - u, 1 - v};
    if (rotation == 270) uv = {1 - v, u};
    uv.u += offsetX;
    if (clamp) return {std::clamp(uv.u, 0.f, 1.f), std::clamp(uv.v, 0.f, 1.f)};
    if (repeat) return {uv.u - std::floor(uv.u), uv.v - std::floor(uv.v)};
    return mirror ? UV{ae::mirror(uv.u), ae::mirror(uv.v)} : uv;
  }
};

}  // namespace qcut::transitions::ae
