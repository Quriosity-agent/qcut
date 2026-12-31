#pragma once

#include "ae-layers.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions {

class FlashGate {
  Sampler image_;
  AEInputs inputs_;
  bool black_, exposure_;

 public:
  static bool supports(std::string_view id) {
    return id == "flash-black" || id == "flash-white" || id == "exposure-white";
  }

  FlashGate(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), black_(id == "flash-black"), exposure_(id == "exposure-white") {
    if (!supports(id)) throw std::invalid_argument("Unknown flash transition");
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const float p = timeProgress(progress);
    const float u = std::min(p, 1 - p);
    const float gain = std::exp2(16 * u * u * (3 - 2 * u));
    // Both white flashes keep A through the descending side of the pulse.
    const auto source = black_ && p >= .5f ? b : a;
    const float level = black_ ? 0 : 1;
    ae::parallelPass(image_, out, [&](float, float, std::size_t offset) {
      auto color = readColor(source, offset);
      Color flash{level, level, level, 1};
      float weight = u * 2;
      if (exposure_) {
        for (int k = 0; k < 4; ++k) flash[k] = std::max(1.f / 256, color[k] / 255 - 1.f / 128);
        weight = flash[3];
        for (int k = 0; k < 3; ++k) flash[k] = std::min(1.f, flash[k] * (gain * weight));
      }
      // The shader stores only this mix, so its float rounding in 0..1 decides half bytes.
      for (int k = 0; k < 3; ++k)
        color[k] = rgba8::toByte(rgba8::mix(color[k] / 255, flash[k], weight));
      // Alpha still mixes in bytes: every native frame is opaque and cannot show its ties.
      color[3] = std::fma(weight, 255 * flash[3] - color[3], color[3]);
      return color;
    });
  }
};

}  // namespace qcut::transitions
