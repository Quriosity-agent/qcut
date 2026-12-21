#pragma once

#include "ae-animated-value.hpp"
#include "ae-motion.hpp"

namespace qcut::transitions::ae {

struct PanShutter {
  AnimatedValue x, y, scale;
  double lag;
  float center, aperture;
  unsigned maximum;

  void read(MediaArchive& archive) {
    archive.record(lag, center, aperture, maximum);
    checkMedia(lag >= 0 && lag <= 1 && center >= -1 && center <= 1 &&
               aperture >= 0 && aperture <= 1 && maximum >= 8 && maximum <= 64);
    x.read(archive, -8, 8);
    y.read(archive, -8, 8);
    scale.read(archive, .01, 16);
  }

  struct Pose { float cx, cy, inverse; };
  using Trajectory = std::array<Pose, 11>;

#ifdef QCUT_METAL_AE_MOTION
  static bool metal(const Sampler& image, Pixels src, Output out,
                    const Trajectory& poses, unsigned taps);
#endif

  void draw(const Sampler& image, Pixels input, Output result, double t) const {
    const float x0 = x.at(t - lag), x1 = x.at(t);
    const float y0 = y.at(t - lag), y1 = y.at(t);
    const float s0 = scale.at(t - lag), s1 = scale.at(t);
    Trajectory poses;
    for (unsigned i = 0; i < poses.size(); ++i) {
      const float u = 1 + center + aperture * i / 10;
      poses[i] = {std::lerp(x0, x1, u), std::lerp(y0, y1, u),
                  1 / std::max(.01f, std::lerp(s0, s1, u))};
    }
#ifdef QCUT_METAL_AE_MOTION
    if (metal(image, input, result, poses, maximum)) return;
#endif
    const RasterGrid grid(image);
    parallelPass(image, result, [&](float x, float y, std::size_t) {
      const auto seed = grid.seed(std::size_t(x), std::size_t(y), true);
      std::array<UV, 11> path{};
      for (unsigned i = 0; i < poses.size(); ++i) {
        const auto p = poses[i];
        path[i] = {.5f + (x / image.width - p.cx) * p.inverse,
                   .5f + (y / image.height - p.cy) * p.inverse};
      }
      Shutter shutter;
      shutter.taps = maximum;
      Color sum{};
      for (unsigned k = 0; k < shutter.taps; ++k) {
        const float position = 2 * shutter.phase(seed, k);
        const int j = std::clamp(int(position), 0, 9);
        const auto a = path[j], b = path[j + 1];
        const UV uv{mirror(std::lerp(a.u, b.u, position - j)), mirror(std::lerp(a.v, b.v, position - j))};
        const auto tap = texture(image, input, uv);
        for (unsigned c = 0; c < 4; ++c) sum[c] += tap[c];
      }
      for (auto& c : sum) c /= shutter.taps;
      return sum;
    });
  }
};
}  // namespace qcut::transitions::ae
