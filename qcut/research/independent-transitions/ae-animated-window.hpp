#pragma once

#include "ae-archive.hpp"
#include "ae-keyframes.hpp"
#include "ae-window.hpp"

namespace qcut::transitions::ae {

class AnimatedValue {
  double constant_ = 0;
  std::optional<Track<1>> curve_;

 public:
  void read(MediaArchive& archive, double low, double high) {
    int count;
    archive.record(count, constant_);
    checkMedia((count == 0 || (count >= 2 && count <= 32)) &&
               low <= constant_ && constant_ <= high);
    if (!count) return;
    std::vector<Segment<1>> segments;
    double previousTime = -1, previousValue = 0;
    Easing previousCurve{};
    bool hold = false;
    for (int i = 0; i < count; ++i) {
      double time, value;
      Easing curve{};
      bool step;
      archive.record(time, value, step, curve.x1, curve.y1, curve.x2, curve.y2);
      checkMedia(time > previousTime && time >= 0 && time <= 60 && low <= value && value <= high);
      for (double c : {curve.x1, curve.y1, curve.x2, curve.y2}) checkMedia(c >= 0 && c <= 1);
      if (i) segments.push_back({previousTime, time, {previousValue}, {value}, previousCurve, hold});
      previousTime = time;
      previousValue = value;
      previousCurve = curve;
      hold = step;
    }
    curve_.emplace(std::move(segments));
  }

  float at(double time) const {
    return curve_ ? curve_->at(time).value()[0] : constant_;
  }
};

struct AnimatedWindow {
  AnimatedValue cx, cy, width, height, degrees, radius, feather, opacity;
  AnimatedValue left, top, right, bottom;
  bool inner = false;

  void read(MediaArchive& archive) {
    archive.record(inner);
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
                    radius.at(t), feather.at(t), opacity.at(t), inner};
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
