#pragma once

#include "ae-keyframes.hpp"

namespace qcut::transitions {

struct CircleSplitParameters {
  float offset;
  float offsetB;
  float gaussian;
  float spin;
  float radial;
  bool incoming;
  bool overlay;
  bool outgoing;
};

class CircleSplitAnimation {
  static constexpr double begin = 0.166667;
  static constexpr double seam = 0.48;
  static constexpr double end = 0.85;
  static constexpr double blurGain = 1.6;
  static constexpr ae::Easing accelerate{1, 0, 0.9999, 1};
  static constexpr ae::Easing settle{0.0001, 0, 0.3, 1};
  static constexpr ae::Easing brake{0.0001, 0, 0, 1};

  // Even the straight slide is parameterized by the sampled path length.
  static ae::Segment<2> slide(double start, double stop, double x, ae::Easing curve) {
    const ae::Point<2> from{x, 540}, to{x + 540, 540};
    return {.start = start, .end = stop, .from = from, .to = to, .easing = curve,
            .path = ae::MotionPath<2>(from, from, to, to)};
  }

  const ae::Track<2> left_{slide(begin, seam, 540, accelerate), slide(seam, end, 1080, settle)};
  const ae::Track<2> right_{slide(begin, seam, -540, accelerate), slide(seam, end, 0, settle)};
  const ae::Track<1> gaussian_{
      {begin, seam, {0}, {50}, {1, 6.4e-8, 0.9999, 1}},
      {seam, end, {50}, {0}, settle}};
  const ae::Track<1> radial_{
      {begin, seam, {0}, {15}, accelerate},
      {seam, end, {15}, {0}, brake}};
  const ae::Track<1> spin_{
      {begin, seam, {0}, {180}, {1, -4.54e-7, 0.9999, 1}},
      {seam, end, {180}, {360}, brake}};

  static float offset(const ae::Track<2>& path, double time) {
    // Position vectors are rounded before converting the composition to UVs.
    const float x = float(path.at(time).value()[0]);
    return float(x / 1080.0 - 0.5);
  }

 public:
  CircleSplitParameters sample(double progress) const {
    const double t = std::round(progress * 1'000'000) / 1'000'000;
    return {
        offset(left_, t), offset(right_, t),
        float(gaussian_.at(t).value()[0] * blurGain),
        float(spin_.at(t).value()[0]),
        float(radial_.at(t).value()[0] * blurGain),
        // Layer visibility includes both bounds, so the mattes meet for one tick.
        t >= seam, t <= end, t <= seam,
    };
  }
};

}  // namespace qcut::transitions
