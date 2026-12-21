#pragma once

#include "ae-layers.hpp"
#include "ae-spatial-path.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

class PagePeel {
  std::optional<Track<2>> path_;
  float radius_;

 public:
  void read(MediaArchive& archive) {
    archive.record(radius_);
    checkMedia(radius_ >= .0001f && radius_ <= 1);
    path_ = readSpatialPath(archive, 1);
  }

  void draw(const Sampler& image, Pixels back, Pixels front, Output out, double time) const {
    const auto fold = path_->at(time).value();
    // The fold travels from the lower-left corner in upward UV coordinates.
    const float fx = fold[0], fy = fold[1];
    const float dx = std::max(.001f, fx), dy = std::max(.001f, fy);
    const float length = std::hypot(dx, dy), nx = dx / length, ny = dy / length;
    const float quarter = 1.570796f * radius_;
    const float tangent = fx * nx + fy * ny + std::min(0.f, quarter - .5f * length);
    const auto sample = [&](Pixels face, UV uv) {
      return uv.inside() ? texture(image, face, uv) : Color{};
    };
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float u = x / image.width, v = y / image.height;
      const float d = nx * u + ny * (1 - v) - tangent;
      if (d < -radius_) return Color{};
      // Unroll the visible cylinder. Both faces meet at its silhouette.
      const float arc = d >= 0 ? d : radius_ * std::asin(d / radius_);
      const float shift = arc - d;
      const float reflected = shift - 2 * (arc + quarter);
      const Color a = sample(back, {u + nx * shift, v - ny * shift});
      const Color b = sample(front, {u + nx * reflected, v - ny * reflected});
      return mixColor(a, b, b[3] / 255);
    });
  }
};

}  // namespace qcut::transitions::ae
