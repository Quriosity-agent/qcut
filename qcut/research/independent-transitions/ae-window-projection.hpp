#pragma once

#include "ae-keyframes.hpp"
#include "ae-layers.hpp"
#include <memory>
#include <numbers>

namespace qcut::transitions::ae {
struct OrbitPanel {
  Point<2> position;
  float scale, radius, feather;
  bool inner, second;
};

struct alignas(16) PanelCamera {
  std::array<float, 16> view{}, projection{};
  float radius, feather;

  PanelCamera(const Sampler& size, const OrbitPanel& panel) {
    const double aspect = double(size.width) / size.height;
    constexpr double radians = std::numbers::pi / 360;
    const double distance = aspect / std::tan(39.5977527100313 * radians);
    const float fovy = std::atan(1 / distance) / radians;
    const float focal = 1 / std::tan(fovy / 360 * std::numbers::pi_v<float>);
    const float unit = float(std::min(size.width, size.height)) / 512;
    radius = panel.radius * unit;
    feather = (panel.inner ? 1 : -1) * (panel.feather * unit + .1f);
    // The clip spans 1280 units horizontally. The orbit travels in camera X and Z.
    view[0] = panel.scale * float(aspect);
    view[5] = panel.scale;
    view[10] = 2 * panel.scale;
    view[12] = (float(640 + panel.position[0]) - 640) * aspect / 640;
    view[14] = -float(distance) - float(float(panel.position[1]) * aspect / 640);
    view[15] = 1;
    // Inverse perspective, with the near and far planes at .1 and 1000.
    projection[0] = 1 / (focal / float(aspect));
    projection[5] = 1 / focal;
    projection[11] = -4.9995f;
    projection[14] = -1;
    projection[15] = (1000.f + .1f) / (2 * 1000 * .1f);
  }
};

#ifdef QCUT_METAL_AE_WINDOW
class PanelRenderer {
  struct Textures;
  std::shared_ptr<Textures> textures_;

 public:
  bool render(const Sampler&, Pixels, Pixels, Output, std::span<const OrbitPanel>);
};
#endif
}  // namespace qcut::transitions::ae
