#pragma once

#include "ae-animated-value.hpp"
#include "ae-window.hpp"

namespace qcut::transitions::ae {

struct AnimatedWindow {
  AnimatedValue cx, cy, width, height, degrees, radius, feather, opacity;
  AnimatedValue left, top, right, bottom;
  std::optional<Track<2>> path;
  std::optional<AnimatedValue> parentScale;
  std::optional<std::array<AnimatedValue, 2>> tilt;
  bool bridgeAtStop = false;
  float anchorX = .5f, anchorY = .5f;
  bool inner = false, mirror = false;

  void read(MediaArchive& archive) {
    int flags;
    archive.record(flags);
    checkMedia(flags >= 0 && flags <= 127);
    if (flags & 4) {
      archive.record(anchorX, anchorY);
      checkMedia(std::abs(anchorX) <= 8 && std::abs(anchorY) <= 8);
    }
    if (flags & 8) {
      int count;
      archive.record(count);
      checkMedia(count >= 1 && count <= 31);
      std::vector<Segment<2>> segments;
      for (int i = 0; i < count; ++i) {
        Segment<2> step{};
        Point<2> first{}, last{};
        auto& curve = step.easing;
        archive.record(step.start, step.end, curve.x1, curve.y1, curve.x2, curve.y2,
                       step.from[0], step.from[1], first[0], first[1], last[0], last[1],
                       step.to[0], step.to[1]);
        checkMedia(step.start >= 0 && step.end <= 60 && step.start < step.end &&
                   (!i || step.start == segments.back().end));
        for (double c : {curve.x1, curve.y1, curve.x2, curve.y2}) checkMedia(c >= 0 && c <= 1);
        for (auto point : {step.from, first, last, step.to}) {
          for (double c : point) checkMedia(std::abs(c) <= 16);
        }
        // The path solver uses a fixed distance epsilon in design pixels.
        for (auto point : {&step.from, &first, &last, &step.to}) {
          for (auto& c : *point) c *= 1080;
        }
        step.path.emplace(step.from, first, last, step.to);
        segments.push_back(std::move(step));
      }
      path.emplace(std::move(segments));
    }
    inner = (flags & 1) != 0;
    mirror = (flags & 2) != 0;
    bridgeAtStop = (flags & 32) != 0;
    if (flags & 16) parentScale.emplace().read(archive, 0, 32);
    if (flags & 64) {
      for (auto& angle : tilt.emplace()) angle.read(archive, -36000, 36000, true);
    }
    cx.read(archive, -16, 16);
    cy.read(archive, -16, 16);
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
    if (path) {
      const auto position = path->at(t).value();
      // Parent translation and the child path share one rasterization.
      pose.cx += position[0] / 1080 - .5;
      pose.cy += position[1] / 1080 - .5;
    }
    pose.expanded = path.has_value() || anchorX != .5f || anchorY != .5f;
    if (backing) pose.radius = pose.feather = 0;
    if (parentScale) {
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
