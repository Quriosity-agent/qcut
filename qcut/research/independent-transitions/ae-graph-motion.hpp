#pragma once

#include "ae-layers.hpp"
#include "ae-motion.hpp"

namespace qcut::transitions::ae {

struct MotionBlur {
  enum class RadialTarget { Texture, Canvas };

  Shutter shutter{};
  float zoomAmount = 0;

  static MotionBlur slide(float current, float previous, float aperture, float center,
                          int minimum, int maximum) {
    // Shutter weights run from the previous pose (0) to the current pose (1).
    Shutter path(current, previous, .5f, .5f, 1. + center, aperture);
    const float travel = std::abs(path.offsets.back() - path.offsets.front());
    path.taps = unsigned(minimum + (maximum - minimum) * smoothStep(0.f, .2f, travel));
    return {path};
  }

#ifdef QCUT_METAL_AE_MOTION
  bool metal(const Sampler& image, Pixels src, Output out,
             RadialTarget target = RadialTarget::Texture) const;
#endif

  void draw(const Sampler& image, Pixels src, Output out,
            RadialTarget target = RadialTarget::Texture) const {
    if (!zoomAmount && !shutter.offsets.front() && !shutter.offsets.back()) {
      std::copy(src.begin(), src.end(), out.begin());
      return;
    }
#ifdef QCUT_METAL_AE_MOTION
    if (metal(image, src, out, target)) return;
#endif
    const RasterGrid grid(image);
    if (!zoomAmount) {
      horizontalMotion(image, grid, src, out, {0, image.height}, shutter, true);
      return;
    }
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const auto uv = grid.seed(std::size_t(x), std::size_t(y), target == RadialTarget::Canvas);
      return zoom(image, src, uv, zoomAmount, .5f);
    });
  }
};

}  // namespace qcut::transitions::ae
