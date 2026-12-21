#pragma once

#include "ae-blend.hpp"
#include "ae-deep-glow.hpp"
#include "ae-keyframes.hpp"
#include "ae-turbulence.hpp"

namespace qcut::transitions {

class ElectricCurrent {
  Sampler image_;
  AEInputs inputs_;
  ae::DeepGlow glow_;
  std::vector<std::uint8_t> field_, temporary_, highlight_;

  static Color extract(Color source, float low, float high = 255) {
    if (!source[3]) return {};
    for (int i = 0; i < 3; ++i) source[i] *= 255 / source[3];
    const float luminance = .3f * source[0] + (150 * source[1] + 28.5f * source[2]) / 255;
    return luminance > low && luminance <= high ? ae::quantize(source) : Color{};
  }

 public:
  ElectricCurrent(int width, int height) : image_(width, height) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    using namespace ae;
    if (copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double t = std::round(progress * 1e6) / 1e6 * 1.166657;
    const double phase = t / 1.166667;
    temporary_.resize(out.size());
    if (t < 1.13333) {
      highlight_.resize(out.size());
      const float evolution = 12 * Easing{.64, .36, .999, 1}.sample(phase);
      Turbulence{.08f, evolution, .4f, .25f, false, 10}.draw(image_, a, temporary_, field_);
      const float lower = 255 * Easing{.44910412, .068487926, .623767648, .924614068}.sample(phase);
      const float upper = 255 * Easing{.439421933, .089676212, .645828842, .970971746}.sample(phase);
      parallelPass(image_, highlight_, [&](float, float, std::size_t i) {
        const float alpha = extract(readColor(temporary_, i), lower, upper)[3];
        return Color{alpha, alpha * .962385f, alpha * .736695f, alpha};
      });
      glow_.apply(image_, highlight_, out, 1.4f, .501956f, 0, 258);
      static const Track<1> threshold{{.033333, 1.133333, {0}, {255}, {.45, .08, .65, .96}}};
      const float low = threshold.at(t)->front();
      parallelPass(image_, temporary_, [&](float, float, std::size_t i) {
        const auto base = quantize(normal(readColor(b, i), extract(readColor(a, i), low)));
        return composite(base, readColor(out, i), 1, BlendMode::Screen);
      });
    } else {
      std::copy(b.begin(), b.end(), temporary_.begin());
    }
    static const Track<1> size{{0, .433333, {0}, {.0035}, {.568852972, 0, .901293307, 1}},
                               {.433333, 1.166667, {.0035}, {0}, {.081009433, 0, .343381371, 1}}};
    const float strength = size.at(t)->front();
    const float drift = 4 * Easing{.5, .077777778, .5, .922222222}.sample(phase);
    Turbulence{strength, drift, 1.3f, .25f, false, 1, true}.draw(image_, temporary_, out, field_);
  }
};

}  // namespace qcut::transitions
