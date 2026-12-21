#pragma once

#include "ae-keyframes.hpp"

namespace qcut::transitions {

struct SmokeParameters {
  float zoomBlur;
  float wavePixels;
  float positionY;
  float scale;
  float opacity;
  float exposure;
};

class SmokeAnimation {
  static constexpr double duration = 1.5;
  static constexpr ae::Easing diagonal{0.166666667, 0.166666667, 0.833333333, 0.833333333};
  static constexpr ae::Easing grow{0.33333333, 0, 0, 1.000000069};
  static constexpr ae::Easing flash{0.33333333, 0, 0.66666667, 1};

  const ae::Track<1> blur_{{0, duration, {0}, {90}, diagonal}};
  const ae::Track<1> wave_{{0, duration, {0}, {20}, diagonal}};
  const ae::Track<1> alpha_{{0, duration, {100}, {0}, diagonal}};
  const ae::Track<1> exposure_{
      {0.033333, 0.2, {0}, {3}, flash},
      {0.2, 0.366667, {3}, {0}, flash}};
  const ae::Track<3> scale_{{
      .start = 0, .end = duration, .from = {100, 100, 100}, .to = {200, 200, 100},
      .easing = grow,
      .axes = std::array{grow, grow, ae::Easing{0.33333333, 0.33333333, 0.66666667, 0.66666667}}}};
  const ae::Track<3> position_{{
      .start = 0, .end = duration, .from = {640, 360, 0}, .to = {640, 0, 0},
      .easing = {0.333333, 0, 0, 1},
      .path = ae::MotionPath<3>({640, 360, 0}, {640, 300, 0}, {640, 60, 0}, {640, 0, 0})}};

 public:
  SmokeParameters sample(double progress) const {
    // The bridge seeks on a one-second clock. The AE composition ends
    // ten microseconds before its final key, even on a retimed cut.
    const double tick = std::round(progress * 1'000'000) / 1'000'000;
    const double t = tick * (duration - 0.00001);
    const bool adjustment = t >= 1.0 / 30 && t < 2.0 / 3;
    return {
        float(blur_.at(t).value()[0] / 200),
        float(wave_.at(t).value()[0]),
        float(position_.at(t).value()[1] / 720),
        float(scale_.at(t).value()[0] / 100),
        float(alpha_.at(t).value()[0] / 100),
        adjustment ? float(exposure_.at(t).value()[0]) : 0.f,
    };
  }
};

}  // namespace qcut::transitions
