#pragma once

#include "ae-window-projection.hpp"
#include <numbers>

namespace qcut::transitions::ae {

struct ShutterProjection {
  // Camera-space vectors for the right, top and centre of the unit plane.
  struct alignas(16) Frame {
    std::array<float, 4> right, up, center;
  };
  std::array<Frame, 6> frames{};
  std::array<float, 16> projection{};
  float dither = 1, border = 0;
  unsigned taps = 24;
  std::uint16_t composite = 0, twoSided = 0;

  // The field of view is defined on the canvas. The projection matrix
  // uses the aspect of the rounded intermediate texture.
  float setLens(const Sampler& image, const Sampler& reduced, double fovDegrees) {
    constexpr double halfDegrees = std::numbers::pi / 360;
    const double aspect = double(image.width) / image.height;
    const double distance = aspect / std::tan(fovDegrees * halfDegrees);
    const float focal = float(distance);
    projection = inversePanelProjection(focal, float(reduced.width) / reduced.height);
    return focal;
  }

#ifdef QCUT_METAL_AE_MOTION
  bool metalRed(const Sampler& plate, Pixels src, const Sampler& image, std::span<float> out) const;
  bool metalBottomUp(const Sampler& image, Pixels src, const Sampler& reduced, Output out,
                     Pixels background = {}) const;
  bool metal(const Sampler& image, Pixels src, const Sampler& reduced, Output out,
             Pixels background = {}) const;
#endif
};

}  // namespace qcut::transitions::ae
