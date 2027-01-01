#pragma once

#include "ae-archive.hpp"
#include "ae-keyframes.hpp"
#include "ae-split-easing.hpp"
#include <span>

namespace qcut::transitions::ae {

class AnimatedValue {
  double constant_ = 0, units_ = 1;
  std::optional<Track<1>> curve_;

 public:
  enum class Spatial { None, Depth, UniformScale };

  void read(MediaArchive& archive, double low, double high, bool angle = false,
            Spatial spatial = Spatial::None, bool equalKeyOffsets = false) {
    // Uniform scale is a three-axis track in percent. Depth only moves Z.
    const bool scale = spatial == Spatial::UniformScale;
    units_ = scale ? 100. : 1.;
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
      if (i) {
        Segment<1> segment{previousTime, time, {previousValue * units_}, {value * units_}, previousCurve, hold};
        // Some scalar properties store a displacement curve when both keys
        // have the same value. Diagonal (linear) controls still denote a flat track.
        const bool shaped = previousCurve.x1 != previousCurve.y1 || previousCurve.x2 != previousCurve.y2;
        segment.additive = equalKeyOffsets && shaped && !hold && previousValue == value;
        if (!hold && (scale || (spatial == Spatial::Depth && previousValue != value))) {
          segment.path.emplace(segment.from, segment.from, segment.to, segment.to, scale ? std::sqrt(3.) : 1.);
        }
        segments.push_back(std::move(segment));
      }
      previousTime = time;
      previousValue = value;
      previousCurve = curve;
      hold = step;
    }
    if (!angle && spatial == Spatial::None && !equalKeyOffsets) {
      if (auto original = restoreSplitEasing(segments)) {
        curve_ = std::move(original);
        return;
      }
    }
    curve_.emplace(std::move(segments));
  }

  std::span<const Segment<1>> segments() const {
    return curve_ ? curve_->segments() : std::span<const Segment<1>>{};
  }

  bool animated() const { return curve_.has_value(); }

  double value(double time) const {
    return curve_ ? curve_->at(time).value()[0] / units_ : constant_;
  }

  float at(double time) const { return static_cast<float>(value(time)); }
};

}  // namespace qcut::transitions::ae
