#pragma once

#include "ae-animated-value.hpp"
#include "ae-layers.hpp"
#include "ae-motion.hpp"

namespace qcut::transitions::ae {

struct TiltShutter {
  AnimatedValue scale, previousScale, pitch, previousPitch;
  float fov, aperture, center;
  unsigned samples;

  void read(MediaArchive& archive) {
    archive.record(fov, aperture, center, samples);
    checkMedia(fov >= 1 && fov <= 170 && aperture >= 0 && aperture <= 1 &&
               center >= -1 && center <= 1 && samples >= 2 && samples <= 64);
    scale.read(archive, .01, 16);
    previousScale.read(archive, .01, 16);
    pitch.read(archive, -360, 360);
    previousPitch.read(archive, -360, 360);
  }

  struct Plane {
    float inverseScale, cosine, depth;
    UV map(UV point) const {
      const float y = .5f - point.v;
      const float denominator = cosine + y * depth;
      if (denominator <= 0 || cosine <= 0) return {-10000, -10000};
      const float factor = inverseScale / denominator;
      const UV result{.5f + (point.u - .5f) * factor * cosine, .5f - y * factor};
      if (std::abs(result.u - .5f) > 5 || std::abs(result.v - .5f) > 5) return {-10000, -10000};
      return result;
    }
  };

  void draw(const Sampler& image, Pixels src, Output dst, double time, std::vector<std::uint8_t>& scratch) const {
    const float zoom = scale.at(time), priorZoom = previousScale.at(time);
    const float angle = pitch.at(time), priorAngle = previousPitch.at(time);
    const float focal = 2 * std::tan(.5f * fov * radians) * image.height / image.width;
    std::array<Plane, 6> planes{};
    for (unsigned i = 0; i < planes.size(); ++i) {
      const float t = 1 + center + aperture * i / 5;
      const float theta = radians * std::lerp(priorAngle, angle, t);
      planes[i] = {1 / std::max(.0001f, std::lerp(priorZoom, zoom, t)),
                   std::cos(theta), std::sin(theta) * focal};
    }
    const float ratio = .5f + .5f * std::pow(1.f - aperture, 3.f);
    const Sampler reduced{std::size_t(image.width * ratio + .5f), std::size_t(image.height * ratio + .5f)};
    scratch.resize(reduced.width * reduced.height * 4);
    // The projection uses the rounded intermediate aspect, the pose uses the full canvas.
    const float fit = float(reduced.width * image.height) / (reduced.height * image.width);
    const RasterGrid grid(reduced);
    Shutter shutter;
    shutter.taps = samples;
    parallelPass(reduced, scratch, [&](float x, float y, std::size_t) {
      const auto seed = grid.seed(std::size_t(x), std::size_t(y), true);
      const UV point{.5f + (x / reduced.width - .5f) * fit, y / reduced.height};
      std::array<UV, 6> trajectory;
      for (unsigned i = 0; i < planes.size(); ++i) trajectory[i] = planes[i].map(point);
      Color sum{};
      for (unsigned k = 0; k < samples; ++k) {
        const float t = shutter.phase(seed, k);
        const int lo = std::clamp(int(t), 0, 4);
        const auto a = trajectory[lo], b = trajectory[lo + 1];
        const UV uv{a.u + (b.u - a.u) * (t - lo), a.v + (b.v - a.v) * (t - lo)};
        if (!uv.inside()) continue;
        const auto sample = texture(image, src, uv);
        for (unsigned c = 0; c < 4; ++c) sum[c] += sample[c];
      }
      for (auto& c : sum) c /= samples;
      return sum;
    });
    parallelPass(image, dst, [&](float x, float y, std::size_t) {
      return texture(reduced, scratch, {x / image.width, y / image.height});
    });
  }
};

}  // namespace qcut::transitions::ae
