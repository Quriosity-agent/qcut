#pragma once

#include "ae-animated-value.hpp"
#include "ae-motion.hpp"

namespace qcut::transitions::ae {

struct StretchShutter {
  AnimatedValue x, y, scaleX, scaleY;
  double lag;
  float center, aperture;
  unsigned minimum, maximum;

  void read(MediaArchive& archive) {
    archive.record(lag, center, aperture, minimum, maximum);
    checkMedia(lag >= 0 && lag <= 1 && center >= -1 && center <= 1 &&
               aperture >= 0 && aperture <= 1 && minimum >= 2 && minimum <= maximum &&
               maximum <= 64);
    x.read(archive, -8, 8, true);
    y.read(archive, -8, 8, true);
    scaleX.read(archive, .01, 16, true);
    scaleY.read(archive, .01, 16, true);
  }

  struct Pose {
    UV center, inverse;
    UV map(UV uv) const {
      return {.5f + (uv.u - center.u) * inverse.u, .5f + (uv.v - center.v) * inverse.v};
    }
  };

#ifdef QCUT_METAL_AE_MOTION
  static bool metal(const Sampler& image, Pixels source, Output output,
                    const std::array<Pose, 6>& poses, unsigned minimum, unsigned maximum);
#endif

  void draw(const Sampler& image, Pixels source, Output output, double t, float exposure) const {
    std::array<Pose, 6> poses;
    for (unsigned i = 0; i < poses.size(); ++i) {
      const float phase = 1 + center + exposure * (float(i) / (poses.size() - 1));
      const auto sample = [&](const AnimatedValue& track) {
        return std::lerp(track.at(t - lag), track.at(t), phase);
      };
      poses[i] = {{sample(x), sample(y)},
                  {1 / std::max(.01f, sample(scaleX)), 1 / std::max(.01f, sample(scaleY))}};
    }
#ifdef QCUT_METAL_AE_MOTION
    if (metal(image, source, output, poses, minimum, maximum)) return;
#endif
    const RasterGrid grid(image);
    parallelPass(image, output, [&](float px, float py, std::size_t) {
      const UV seed = grid.seed(std::size_t(px), std::size_t(py), true);
      const UV uv{px / image.width, py / image.height};
      std::array<UV, 6> path;
      for (unsigned i = 0; i < poses.size(); ++i) path[i] = poses[i].map(uv);
      const float travel = std::hypot(path.back().u - path.front().u, path.back().v - path.front().v);
      Shutter shutter;
      shutter.taps = minimum + unsigned((maximum - minimum) * smoothStep(0, .2f, travel));
      Color sum{};
      for (unsigned k = 0; k < shutter.taps; ++k) {
        const float at = shutter.phase(seed, k);
        const int left = std::clamp(int(at), 0, 4);
        const auto a = path[left], b = path[left + 1];
        accumulate(sum, texture(image, source, {mirror(std::lerp(a.u, b.u, at - left)),
                                                mirror(std::lerp(a.v, b.v, at - left))}));
      }
      for (auto& c : sum) c /= shutter.taps;
      return sum;
    });
  }
};

}  // namespace qcut::transitions::ae
