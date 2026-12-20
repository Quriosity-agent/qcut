#pragma once

#include "ae-layers.hpp"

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
    const float level = black_ ? 0 : 255;
    ae::parallelPass(image_, out, [&](float, float, std::size_t offset) {
      auto color = readColor(source, offset);
      if (!exposure_) return mixColor(color, {level, level, level, 255}, u * 2);
      const auto base = color;
      for (auto& c : color) c = std::max(255.f / 256, c - 510.f / 256);
      for (int k = 0; k < 3; ++k) color[k] *= gain * color[3] / 255;
      for (auto& c : color) c = std::nearbyint(std::min(255.f, c));
      return mixColor(base, color, color[3] / 255);
    });
  }
};

}  // namespace qcut::transitions
