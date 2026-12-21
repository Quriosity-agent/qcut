#pragma once

#include "ae-blend.hpp"
#include "ae-graph-motion.hpp"
#include "ae-keyframes.hpp"
#include "ae-spectral-glow.hpp"
#include "ae-turbulence.hpp"

namespace qcut::transitions {

class StrongRays {
  Sampler image_;
  AEInputs inputs_;
  ae::SpectralGlow glow_;
  std::vector<std::uint8_t> motion_, blur_, base_, scratch_;

  struct Phase {
    float size, evolution, zoom, gain, offset, opacity;

    static Phase outgoing(double t) {
      using namespace ae;
      constexpr double end = .833333333, start = .166666667;
      static const Track<1> size{{.2, .5, {0}, {.5}, {.8, .00384, .2, .99616}},
                                 {.5, 1.5, {.5}, {1}, {.8, .0128, end, end}}};
      static const Track<1> evolution{{.2, 1.5, {0}, {4}, {.8, .002311111, end, end}}};
      static const Track<1> zoom{{.2, 1.5, {0}, {.75}, {.8, .005546667, end, end}}};
      static const Track<1> gain{{0, .2, {0}, {1}, {start, 0, .2, .872}},
                                 {.2, 1.5, {1}, {0}, {.8, -.832, end, end}}};
      static const Track<1> offset{{0, .2, {0}, {.5}, {start, 0, .2, .744}},
                                   {.2, 1.5, {.5}, {0}, {.8, -1.664, end, end}}};
      static const Track<1> opacity{{0, 1.5, {1}, {0}, {.8, -.0096, end, end}}};
      return {float(size.at(t)->front()),   float(evolution.at(t)->front()),
              float(zoom.at(t)->front()),   float(gain.at(t)->front()),
              float(offset.at(t)->front()), float(opacity.at(t)->front())};
    }

    static Phase incoming(double t) {
      using namespace ae;
      constexpr Easing ease{.166666667, 0, .833333333, .833333333};
      static const Track<1> size{{0, 1, {1}, {.5}, {.166666667, 0, .833333333, 1}},
                                 {1, 1.3, {.5}, {0}, ease}};
      static const Track<1> gain{
          {0, 1.3, {0}, {1}, ease},
          {1.3, 1.5, {1}, {0}, {.166666667, .166666667, .833333333, .833333333}}};
      static const Track<1> opacity{{0, 1.5, {0}, {1}, ease}};
      const float strength = gain.at(t)->front();
      const float move = t < 1.3 ? 1 - strength : 0;
      return {float(size.at(t)->front()),   4 * move, .75f * move, strength, .5f * strength,
              float(opacity.at(t)->front())};
    }
  };

  void layer(Pixels source, Output out, Phase state, bool incoming) {
    ae::Turbulence{state.size, state.evolution, 3, .25f, false, 5}.draw(image_, source, motion_,
                                                                        scratch_);
    ae::MotionBlur{.zoomAmount = state.zoom}.draw(image_, motion_, blur_);
    glow_.add(image_, blur_, motion_, .6f, state.gain, 50, .2f);
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t i) {
      const float offset = std::min(1.f, state.offset);
      auto value = ae::quantize(ae::channelOffset(image_, motion_, x, y, i, offset, offset));
      if (incoming) return ae::normal(readColor(base_, i), value, state.opacity);
      for (auto& v : value) v *= state.opacity;
      return value;
    });
  }

 public:
  StrongRays(std::size_t w, std::size_t h)
      : image_(w, h), motion_(w * h * 4), blur_(motion_.size()), base_(motion_.size()) {}

  void render(Pixels a, Pixels b, Output out, double p) {
    if (ae::copyEndpoint(image_, a, b, out, p)) return;
    const bool opaque = inputs_.prepare(a, b);
    const double t = std::round(p * 1e6) * .000002;
    if (t >= 1.5) {
      if (opaque) {
        std::copy(b.begin(), b.end(), out.begin());
        return;
      }
      ae::parallelPass(image_, out, [&](float, float, std::size_t i) {
        auto value = readColor(b, i);
        for (auto& channel : value) channel *= b[i + 3] / 255.f;
        return value;
      });
      return;
    }
    layer(a, base_, Phase::outgoing(t), false);
    layer(b, out, Phase::incoming(t), true);
  }
};

}  // namespace qcut::transitions
