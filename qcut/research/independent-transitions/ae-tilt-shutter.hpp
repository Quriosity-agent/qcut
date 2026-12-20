#pragma once

#include "ae-animated-value.hpp"
#include "ae-layers.hpp"
#include "ae-motion.hpp"

namespace qcut::transitions::ae {

struct TiltShutter {
  AnimatedValue scale, previousScale, pitch, previousPitch;
  struct Placement {
    float pivotX, pivotY;
    double lag;
    Point<3> center{};
    std::optional<Track<3>> motion;

    Point<3> at(double time) const {
      return motion ? motion->at(time).value() : center;
    }

    void read(MediaArchive& archive) {
      bool moving;
      archive.record(pivotX, pivotY, lag, moving);
      checkMedia(std::abs(pivotX) <= 8 && std::abs(pivotY) <= 8 && lag >= 0 && lag <= 60);
      const auto point = [&] {
        Point<3> p;
        archive.record(p[0], p[1], p[2]);
        for (double value : p) checkMedia(std::abs(value) <= 16);
        return p;
      };
      center = point();
      if (!moving) return;
      Segment<3> key{};
      auto& e = key.easing;
      archive.record(key.start, key.end, e.x1, e.y1, e.x2, e.y2);
      checkMedia(key.start >= 0 && key.end > key.start && key.end <= 60);
      for (double v : {e.x1, e.y1, e.x2, e.y2}) checkMedia(v >= 0 && v <= 1);
      key.from = center;
      const auto first = point();
      const auto last = point();
      key.to = point();
      key.path.emplace(key.from, first, last, key.to);
      motion.emplace(std::vector<Segment<3>>{std::move(key)});
    }
  };
  std::optional<Placement> placement;
  float fov, aperture, center;
  unsigned samples;

  void read(MediaArchive& archive, bool placed = false) {
    archive.record(fov, aperture, center, samples);
    checkMedia(fov >= 1 && fov <= 170 && aperture >= 0 && aperture <= 1 &&
               center >= -1 && center <= 1 && samples >= 2 && samples <= 64);
    scale.read(archive, .01, 16);
    previousScale.read(archive, .01, 16);
    pitch.read(archive, -360, 360);
    previousPitch.read(archive, -360, 360);
    if (placed) placement.emplace().read(archive);
  }

  struct Plane {
    float inverseScale, cosine, depth;
    float cx = .5f, cy = .5f, pivotX = .5f, pivotY = .5f, distance = 1;
    UV map(UV point) const {
      const float y = .5f - point.v;
      const float denominator = cosine + y * depth;
      if (denominator <= 0 || cosine <= 0) return {-10000, -10000};
      const float factor = inverseScale / denominator;
      // Off-axis translation is in camera space. Scale only the local plane offsets.
      const float projected = distance * cosine + (.5f - cy) * depth;
      const UV result{pivotX + (point.u - .5f) * factor * projected + (.5f - cx) * inverseScale,
                      pivotY - (cy - point.v + y * (distance - 1)) * factor};
      if (std::abs(result.u - .5f) > 5 || std::abs(result.v - .5f) > 5) return {-10000, -10000};
      return result;
    }
  };

#ifdef QCUT_METAL_AE_MOTION
  static bool metal(const Sampler& image, Pixels src, Output dst,
                    const std::array<Plane, 6>& planes, unsigned taps);
#endif

  void draw(const Sampler& image, Pixels src, Output dst, double time, std::vector<std::uint8_t>& scratch) const {
    const float zoom = scale.at(time), priorZoom = previousScale.at(time);
    const float angle = pitch.at(time), priorAngle = previousPitch.at(time);
    const float focal = 2 * std::tan(.5f * fov * radians) * image.height / image.width;
    std::array<Plane, 6> planes{};
    const auto current = placement ? placement->at(time) : Point<3>{};
    const auto past = placement ? placement->at(time - placement->lag) : current;
    for (unsigned i = 0; i < planes.size(); ++i) {
      const float t = 1 + center + aperture * i / 5;
      const float theta = radians * std::lerp(priorAngle, angle, t);
      auto& plane = planes[i];
      plane = {1 / std::max(.0001f, std::lerp(priorZoom, zoom, t)),
               std::cos(theta), std::sin(theta) * focal};
      if (!placement) continue;
      plane.cx = std::lerp(past[0], current[0], t);
      plane.cy = std::lerp(past[1], current[1], t);
      plane.pivotX = placement->pivotX;
      plane.pivotY = placement->pivotY;
      plane.distance += focal * std::lerp(past[2], current[2], t);
    }
#ifdef QCUT_METAL_AE_MOTION
    if (placement && metal(image, src, dst, planes, samples)) return;
#endif
    // Placed layers render into a full-size target before the parent transform.
    const float ratio = placement ? 1.f : .5f + .5f * std::pow(1.f - aperture, 3.f);
    const Sampler reduced{std::size_t(image.width * ratio + .5f), std::size_t(image.height * ratio + .5f)};
    if (!placement) scratch.resize(reduced.width * reduced.height * 4);
    // The projection uses the rounded intermediate aspect, the pose uses the full canvas.
    const float fit = float(reduced.width * image.height) / (reduced.height * image.width);
    const RasterGrid grid(reduced);
    Shutter shutter;
    shutter.taps = samples;
    parallelPass(reduced, placement ? dst : Output(scratch), [&](float x, float y, std::size_t) {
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
    if (placement) return;
    parallelPass(image, dst, [&](float x, float y, std::size_t) {
      return texture(reduced, scratch, {x / image.width, y / image.height});
    });
  }
};

}  // namespace qcut::transitions::ae
