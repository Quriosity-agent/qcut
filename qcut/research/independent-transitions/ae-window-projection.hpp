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

inline std::array<float, 16> inversePanelProjection(float focal, float aspect) {
  // Near and far clip distances are .1 and 1000.
  std::array<float, 16> matrix{};
  matrix[0] = 1 / (focal / aspect);
  matrix[5] = 1 / focal;
  matrix[11] = -4.9995f;
  matrix[14] = -1;
  matrix[15] = (1000.f + .1f) / (2 * 1000 * .1f);
  return matrix;
}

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
    projection = inversePanelProjection(focal, float(aspect));
  }
};

#ifdef QCUT_METAL_AE_WINDOW
struct alignas(16) ScreenPanel {
  std::array<float, 16> view{}, projection{};
  std::array<float, 4> crop{}, transform{};
  float opacity = 1, reveal = 0;
  unsigned full = 0, second = 0, overlay = 0;
  unsigned localPadding = 0, white = 0, mirror = 0, bottomTexture = 0;
};
static_assert(sizeof(ScreenPanel) == 208);

bool projectedFilmEdge(const Sampler& size, float width, float height, Output coverage);

class PanelRenderer {
  struct Textures;
  std::shared_ptr<Textures> textures_;

  template <class Layer>
  bool compose(const Sampler&, Pixels, Pixels, Output, std::span<const Layer>,
               bool over = false, bool bottomUp = false);

 public:
  bool renderOver(const Sampler&, Pixels, Output, ScreenPanel);
  bool renderScreens(const Sampler&, Pixels, Pixels, Output, std::span<const ScreenPanel>,
                     bool bottomUp = false);
  bool render(const Sampler&, Pixels, Pixels, Output, std::span<const OrbitPanel>);
};
#endif
}  // namespace qcut::transitions::ae
