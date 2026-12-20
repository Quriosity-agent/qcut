#pragma once

#include "ae-archive.hpp"
#include "ae-keyframes.hpp"

namespace qcut::transitions::ae {

class AnimatedValue {
  double constant_ = 0;
  std::optional<Track<1>> curve_;

 public:
  void read(MediaArchive& archive, double low, double high, bool angle = false) {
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
      for (double c : {curve.x1, curve.x2}) checkMedia(c >= 0 && c <= 1);
      for (double c : {curve.y1, curve.y2})
        checkMedia(angle ? (c >= -1 && c <= 2) : (c >= 0 && c <= 1));
      if (i) segments.push_back({previousTime, time, {previousValue}, {value}, previousCurve, hold});
      previousTime = time;
      previousValue = value;
      previousCurve = curve;
      hold = step;
    }
    curve_.emplace(std::move(segments));
  }

  double value(double time) const {
    return curve_ ? curve_->at(time).value()[0] : constant_;
  }

  float at(double time) const { return static_cast<float>(value(time)); }
};

}  // namespace qcut::transitions::ae
