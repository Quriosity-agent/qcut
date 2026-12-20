#pragma once

#include "ae-animated-value.hpp"
#include "ae-window.hpp"

namespace qcut::transitions::ae {

struct AnimatedWindow {
  AnimatedValue cx, cy, width, height, degrees, radius, feather, opacity;
  AnimatedValue left, top, right, bottom;
  bool inner = false, mirror = false;

  void read(MediaArchive& archive) {
    int flags;
    archive.record(flags);
    checkMedia(flags >= 0 && flags <= 3);
    inner = (flags & 1) != 0;
    mirror = (flags & 2) != 0;
    cx.read(archive, -16, 16);
    cy.read(archive, -16, 16);
    width.read(archive, 0, 32);
    height.read(archive, 0, 32);
    degrees.read(archive, -36000, 36000);
    radius.read(archive, 0, 256);
    feather.read(archive, 0, 256);
    for (auto* channel : {&opacity, &left, &top, &right, &bottom}) channel->read(archive, 0, 1);
  }

  void draw(const Sampler& size, Pixels front, Output out, double t,
            std::vector<std::uint8_t>& crop, std::vector<std::uint8_t>& scratch) const {
    WindowPose pose{cx.at(t), cy.at(t), width.at(t), height.at(t), degrees.at(t),
                    radius.at(t), feather.at(t), opacity.at(t), inner, mirror};
    const auto l = left.at(t), r = right.at(t), u = top.at(t), b = bottom.at(t);
    if (r <= l || b <= u || pose.opacity == 0) return;
    if (l > 0 || r < 1 || u > 0 || b < 1) {
      // Crop in source space before placement so the crop travels with the card.
      crop.resize(out.size());
      parallelPass(size, crop, [&](float x, float y, std::size_t offset) {
        if (x < l * size.width || x >= r * size.width ||
            y < u * size.height || y >= b * size.height) return Color{};
        return readColor(front, offset);
      });
      front = crop;
    }
    renderWindow(size, front, out, pose, scratch);
  }
};

}  // namespace qcut::transitions::ae
