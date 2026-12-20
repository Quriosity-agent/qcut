#pragma once

#include "ae-animated-value.hpp"
#include "ae-blend.hpp"
#include "ae-card-projection.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

// Invert the projected card at pixel centers. Roll acts on the camera-facing
// axes while spin acts in local UV space before the turn.
struct PhotoPlane {
  AnimatedValue scale, spin, turn;
  float fov, roll, zoom = 1, dx = 0, dy = 0;

  void read(MediaArchive& archive, float aspect) {
    int count;
    archive.record(fov, roll, count);
    checkMedia(fov >= 1 && fov <= 160 && std::abs(roll) <= 360 && count >= 0 && count <= 12);
    float previous = -1;
    for (int i = 0; i < count; ++i) {
      float low, factor, x, y;
      archive.record(low, factor, x, y);
      checkMedia(std::abs(x) <= 8 && std::abs(y) <= 8);
      checkMedia(low >= 0 && low > previous && low <= 65536 && factor >= .01f && factor <= 16);
      if (aspect >= low) {
        zoom = factor;
        dx = x;
        dy = y;
      }
      previous = low;
    }
    scale.read(archive, .01, 16);
    spin.read(archive, -36000, 36000);
    turn.read(archive, -36000, 36000);
  }

  void draw(const Sampler& image, Pixels back, Pixels front, Output out, double t) const {
    const float w = image.width, h = image.height;
    const float focal = w / (2 * std::tan(fov * radians / 2));
    const float cr = std::cos(roll * radians), sr = std::sin(roll * radians);
    const float rotation = spin.at(t) * radians;
    const CardProjection plane(std::cos(rotation), std::sin(rotation), turn.at(t) * radians, 0, focal);
    const float factor = scale.at(t) * zoom;
    parallelPass(image, out, [&](float x, float y, std::size_t index) {
      const auto bg = readColor(back, index);
      x -= w * (.5f + dx);
      y -= h * (.5f + dy);
      const float u = cr * x + sr * y, v = cr * y - sr * x;
      float px, py;
      if (!plane.intersect(u, v, u, v, px, py)) return bg;
      const UV uv{.5f + px / (w * factor), .5f + py / (h * factor)};
      return uv.inside() ? normal(bg, texture(image, front, uv)) : bg;
    });
  }
};

}  // namespace qcut::transitions::ae
