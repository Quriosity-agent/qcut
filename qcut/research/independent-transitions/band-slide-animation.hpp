#pragma once

#include "ae-keyframes.hpp"

namespace qcut::transitions {

struct BandMotion {
  float position, previousPosition;
  float anchor = 0.5f, previousAnchor = 0.5f;
};

struct BandSlideParameters {
  float x, y, scale;
  bool base, outgoing;
  std::array<BandMotion, 6> bands;
};

class BandSlideAnimation {
  static constexpr double size = 580;
  static constexpr double peak = 0.666667;
  static constexpr double finish = 1.333333;
  static constexpr ae::Easing settle{0.166667, 0.166667, 0.14, 1};

  const ae::Track<2> position_{
      {.start = 0, .end = peak, .from = {290, 290}, .to = {314, 308}, .easing = settle,
       .path = ae::MotionPath<2>({290, 290}, {294, 293}, {314, 308}, {314, 308})},
      {.start = peak, .end = finish, .from = {314, 308}, .to = {290, 290},
       .easing = {0.86, 0, 0.14, 1},
       .path = ae::MotionPath<2>({314, 308}, {314, 308}, {294, 293}, {290, 290})}};
  const ae::Track<1> scale_{
      {0, 0.566667, {100}, {121}, {0.034821535, 0.034821536, 0.139161818, 1.000000035}},
      {0.566667, finish, {121}, {100}, {0.64, 3.5e-8, 0.36, 1}}};

  static ae::Segment<2> slide(double start, double end, double from, double to) {
    // Tangents use single-precision pixels, but path lengths are measured in UVs.
    const double tangent = float((to - from) / 6);
    const auto uv = [](double x) -> ae::Point<2> { return {0.5 + x / size, 0.5}; };
    return {.start = start, .end = end, .from = uv(from), .to = uv(to), .easing = settle,
            .path = ae::MotionPath<2>(uv(from), uv(from + tangent), uv(to - tangent), uv(to))};
  }

  struct BandTracks {
    ae::Track<2> incoming, drift, anchor;

    BandTracks(double travel, double nudge)
        : incoming{slide(0.5, finish, travel, 0)}, drift{slide(0, peak, 0, nudge)},
          anchor{slide(peak, finish, 0, travel)} {}
  };
  const BandTracks outer_{640, 30}, middle_{-665, -40};

  static BandMotion motion(const ae::Track<2>& position, double time,
                           const ae::Track<2>* anchor = nullptr) {
    // Motion blur references one composition frame ago, independent of output FPS or seeks.
    const double previous = time - 1.0 / 30;
    BandMotion result{float(position.at(time).value()[0]), float(position.at(previous).value()[0])};
    if (anchor) {
      result.anchor = float(anchor->at(time).value()[0]);
      result.previousAnchor = float(anchor->at(previous).value()[0]);
    }
    return result;
  }

 public:
  BandSlideParameters sample(double progress) const {
    const double tick = std::round(progress * 1'000'000) / 1'000'000;
    const double t = tick * (1.53333333333333 - 0.00001);
    const auto center = position_.at(t).value();
    const auto incoming = motion(outer_.incoming, t);
    const auto outgoing = motion(outer_.drift, t, &outer_.anchor);
    return {
        float(center[0]) / 580.f, float(center[1]) / 580.f, float(scale_.at(t).value()[0]) / 100.f,
        t >= 1.0 / 3, t < 4.0 / 3,
        {incoming, motion(middle_.incoming, t), incoming,
         outgoing, motion(middle_.drift, t, &middle_.anchor), outgoing},
    };
  }
};

}  // namespace qcut::transitions
