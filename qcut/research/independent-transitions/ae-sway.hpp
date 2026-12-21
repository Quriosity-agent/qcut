#pragma once

#include "ae-spatial-path.hpp"
#include "ae-animated-value.hpp"
#include "ae-transform.hpp"
#include "ae-layers.hpp"

namespace qcut::transitions::ae {

struct Sway {
  double lag;
  float weight;
  std::optional<Track<2>> path;
  AnimatedValue rotation;

  void read(MediaArchive& archive) {
    archive.record(lag, weight);
    checkMedia(lag >= 0 && lag <= 1 && weight >= 0 && weight <= 1);
    path = readSpatialPath(archive, 1);
    rotation.read(archive, -36000, 36000, true);
  }

  void draw(const Sampler& image, Pixels src, Output dst, double t) const {
    auto previous = path->at(t - lag).value();
    auto current = path->at(t).value();
    const float x0 = std::lerp(previous[0], current[0], weight) * image.width;
    const float y0 = (1 - std::lerp(previous[1], current[1], weight)) * image.height;
    const float angle = std::lerp(rotation.at(t - lag), rotation.at(t), weight) * radians;
    const float c = std::cos(angle), s = std::sin(angle);
    parallelPass(image, dst, [&](float x, float y, std::size_t) {
      const float dx = x - x0, dy = y - y0;
      const UV uv{.5f + (dx * c + dy * s) / image.width, .5f + (dy * c - dx * s) / image.height};
      return uv.inside() ? texture(image, src, uv) : Color{};
    });
  }
};

}  // namespace qcut::transitions::ae
