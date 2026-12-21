#pragma once

#include "ae-animated-value.hpp"
#include "ae-window.hpp"
#include "ae-spatial-path.hpp"

namespace qcut::transitions::ae {

struct AnimatedWindow {
  AnimatedValue cx, cy, width, height, degrees, radius, feather, opacity;
  AnimatedValue left, top, right, bottom;
  std::optional<Track<2>> path;
  std::optional<AnimatedValue> parentScale;
  std::optional<std::array<AnimatedValue, 2>> tilt;
  std::optional<Track<2>> parentPath;
  float parentX = .5f, parentY = .5f;
  bool bridgeAtStop = false, localPadding = false, halfOpen = false;
  float anchorX = .5f, anchorY = .5f;
  bool inner = false, mirror = false;

  void read(MediaArchive& archive) {
    int flags;
    archive.record(flags);
    checkMedia(flags >= 0 && flags <= 1023);
    if (flags & 4) {
      archive.record(anchorX, anchorY);
      checkMedia(std::abs(anchorX) <= 8 && std::abs(anchorY) <= 8);
    }
    if (flags & 8) path = readSpatialPath(archive, 1080);
    localPadding = (flags & 128) != 0;
    halfOpen = (flags & 512) != 0;
    inner = (flags & 1) != 0;
    mirror = (flags & 2) != 0;
    bridgeAtStop = (flags & 32) != 0;
    if (flags & 16) parentScale.emplace().read(archive, 0, 32);
    if (flags & 256) {
      archive.record(parentX, parentY);
      checkMedia(std::abs(parentX) <= 8 && std::abs(parentY) <= 8);
      parentPath = readSpatialPath(archive, 1080);
    }
    if (flags & 64) {
      for (auto& angle : tilt.emplace()) angle.read(archive, -36000, 36000, true);
    }
    cx.read(archive, -16, 16, true);
    cy.read(archive, -16, 16, true);
    width.read(archive, 0, 32);
    height.read(archive, 0, 32);
    degrees.read(archive, -36000, 36000, true);
    radius.read(archive, 0, 256);
    feather.read(archive, 0, 256);
    for (auto* channel : {&opacity, &left, &top, &right, &bottom}) channel->read(archive, 0, 1);
  }

  void draw(const Sampler& size, Pixels front, Output out, double t,
            std::vector<std::uint8_t>& crop, std::vector<std::uint8_t>& scratch,
            bool backing = false) const {
    WindowPose pose{cx.at(t), cy.at(t), width.at(t), height.at(t), degrees.at(t),
                    radius.at(t), feather.at(t), opacity.at(t), inner, mirror};
    pose.localPadding = localPadding;
    pose.halfOpen = halfOpen;
    if (path) {
      const auto position = path->at(t).value();
      // Parent translation and the child path share one rasterization.
      pose.cx += position[0] / 1080 - .5;
      pose.cy += position[1] / 1080 - .5;
    }
    pose.expanded = path.has_value() || anchorX != .5f || anchorY != .5f;
    if (backing) pose.radius = pose.feather = 0;
    // A nested layer rotates and scales about its own pivot before the parent's transform.
    if (parentPath) {
      const auto position = parentPath->at(t).value();
      const float scale = parentScale ? parentScale->at(t) : 1;
      pose.cx = position[0] / 1080 + (pose.cx - parentX) * scale;
      pose.cy = position[1] / 1080 + (pose.cy - parentY) * scale;
      pose.width *= scale;
      pose.height *= scale;
    } else if (parentScale) {
      const float scale = parentScale->at(t);
      pose.cx = .5f + (pose.cx - .5f) * scale;
      pose.cy = .5f + (pose.cy - .5f) * scale;
      pose.width *= scale;
      pose.height *= scale;
    }
    if (tilt) {
      pose.pitch = (*tilt)[0].at(t);
      pose.yaw = (*tilt)[1].at(t);
    }
    if (pose.pitch != 0 || pose.yaw != 0) {
      pose.anchorX = anchorX;
      pose.anchorY = anchorY;
    } else if (anchorX != .5f || anchorY != .5f) {
      const float angle = pose.degrees * radians;
      const float dx = (.5f - anchorX) * pose.width * size.width;
      const float dy = (.5f - anchorY) * pose.height * size.height;
      pose.cx += (std::cos(angle) * dx - std::sin(angle) * dy) / size.width;
      pose.cy += (std::sin(angle) * dx + std::cos(angle) * dy) / size.height;
    }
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
