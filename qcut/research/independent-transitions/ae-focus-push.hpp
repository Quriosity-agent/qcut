#pragma once

#include "ae-channel-glow.hpp"
#include "ae-directional.hpp"
#include "ae-graph-motion.hpp"
#include "ae-inputs.hpp"
#include "ae-keyframes.hpp"
#include <string_view>

namespace qcut::transitions::ae {

class FocusPush {
  Sampler image_;
  ChannelGlow glow_;
  bool expose_;
  AEInputs inputs_;
  DirectionalPass pass_;
  std::vector<std::uint8_t> first_, second_;

  static double fraction(double t, double start, double end, Easing curve) {
    if (t < start) return 0;
    if (t >= end) return 1;
    return curve.sample((t - start) / (end - start));
  }

  void canvasZoom(Pixels source, Output out, float amount) const {
    MotionBlur{.zoomAmount = amount}.draw(image_, source, out, MotionBlur::RadialTarget::Canvas);
  }

  void speed(Pixels a, Pixels b, Output out, double t) {
    constexpr Easing linear{.166666667, .166666667, .833333333, .833333333};
    const double attack = fraction(t, .166667, .333333, linear);
    const double drift = fraction(t, .333333, 1, linear);
    const double release = fraction(t, 1, 1.233333, linear);
    if (release == 1) {
      std::copy(b.begin(), b.end(), out.begin());
      return;
    }
    const float scaleA = float(1 + .24 * attack + .07 * drift);
    const float scaleB = float(.76 + .24 * release);
    first_.resize(out.size());
    second_.resize(out.size());
    if (attack < 1) {
      canvasZoom(a, first_, float(.15 * (1 - attack)));
      a = first_;
    }
    parallelPass(image_, second_, [&](float x, float y, std::size_t) {
      const float u = x / image_.width - .5f, v = y / image_.height - .5f;
      Color result{};
      if (t >= .666667)
        result = texture(image_, b, {mirror(.5f + u / scaleB), mirror(.5f + v / scaleB)});
      if (t < 1) result = normal(result, texture(image_, a, {.5f + u / scaleA, .5f + v / scaleA}));
      return result;
    });
    const float zoom = t < 1 ? 0.f : float(.15 * (1 - release));
    const double intensity = 50 * (fraction(t, .9, 1, linear) - fraction(t, 1, 1.1, linear));
    if (intensity == 0) return canvasZoom(second_, out, zoom);
    canvasZoom(second_, first_, zoom);
    pass_.render(image_, first_, first_, out, {false, false, 1, intensity, 0, 1});
  }

  void exposure(Pixels a, Pixels b, Output out, double t) {
    constexpr Easing ease{.33333333, 0, .66666667, 1};
    const double mix = fraction(t, .166667, .933333, ease);
    const double fade = fraction(t, .533333, .933333, ease);
    const double pull = fraction(t, .166667, .933333, {.6, 0, .3, 1});
    first_.resize(out.size());
    second_.resize(out.size());
    if (mix == 1) return glow_.add(image_, b, out, float(fade));
    canvasZoom(a, first_, float(1.25 * mix));
    glow_.add(image_, first_, second_, float(1 - mix));
    glow_.add(image_, b, first_, float(fade));
    // The incoming radial pass samples the intermediate glow texture.
    MotionBlur{{}, float(1.25 * (pull - 1))}.draw(image_, first_, out);
    parallelPass(image_, out, [&](float, float, std::size_t i) {
      return normal(readColor(out, i), readColor(second_, i), float(1 - mix));
    });
  }

 public:
  static bool supports(std::string_view id) { return id == "speed-push" || id == "exposure-push"; }

  FocusPush(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), expose_(id == "exposure-push") {
    if (!supports(id)) throw std::invalid_argument("Unsupported focus push");
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double tick = std::round(progress * 1'000'000) / 1'000'000;
    if (expose_) return exposure(a, b, out, 1.3 * tick);
    constexpr double start = 1. / 6;
    speed(a, b, out, start + (1.8 - start) * tick);
  }
};

}  // namespace qcut::transitions::ae
