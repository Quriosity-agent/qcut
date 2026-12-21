#pragma once

#include "ae-animated-value.hpp"

namespace qcut::transitions::ae {

struct Flicker {
  float seed;
  AnimatedValue amplitude, frequency;

  void read(MediaArchive& archive) {
    archive.record(seed);
    checkMedia(seed >= 0 && seed <= 1);
    amplitude.read(archive, 0, 1);
    frequency.read(archive, 0, 100);
  }

  float gain(double time) const {
    const float phase = float(time) * frequency.at(time);
    const auto offset = [&](float period) { return std::fmod(seed, period); };
    constexpr float tau = 6.28318530718f;
    const float wave = .4f * std::sin(tau * (phase + offset(.23f))) +
        .3f * std::sin(tau * (phase * (2.03f + offset(.1f)) + offset(.87f))) +
        .2f * std::cos(tau * (phase * (4 + offset(.83f)) + offset(.47f))) +
        .1f * std::sin(tau * (phase * (4.91f + offset(4.09f)) + offset(.71f)));
    return 1 + amplitude.at(time) * wave;
  }

  void apply(const Sampler& image, Pixels src, Output dst, double time) const {
    const float weight = gain(time);
    parallelPass(image, dst, [&](float, float, std::size_t i) {
      auto pixel = readColor(src, i);
      for (int c = 0; c < 3; ++c) pixel[c] = std::min(pixel[3], pixel[c] * weight);
      return pixel;
    });
  }
};

}  // namespace qcut::transitions::ae
