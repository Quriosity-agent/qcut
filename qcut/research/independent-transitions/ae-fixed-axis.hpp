#pragma once

#include "ae-layers.hpp"
#include <vector>

namespace qcut::transitions::ae {

// Older DirectionBlur and MotionBlur2D passes operate at full resolution and
// use the same taps for every pixel. Only the shutter clips outside the plate.
class FixedAxis {
  struct Tap {
    float displacement, weight;
  };
  std::vector<Tap> taps_;
  bool vertical_;
  bool clip_;

  FixedAxis(bool vertical, bool clip) : vertical_(vertical), clip_(clip) {}

 public:
  static FixedAxis blur(const Sampler& image, bool vertical, float amount, float step) {
    FixedAxis kernel(vertical, false);
    const int count = int(amount);
    const float spacing = step * std::min(image.width, image.height) / 720.f;
    float total = 0;
    for (int i = -count; i <= count; ++i) {
      const float distance = 3.75f * i / std::max(1, count);
      const float weight = std::exp(-.5f * distance * distance);
      kernel.taps_.push_back({i * spacing, weight});
      total += weight;
    }
    for (auto& tap : kernel.taps_) tap.weight /= total;
    return kernel;
  }

  static FixedAxis shutter(const Sampler& image, bool vertical, float position, float previous,
                            float center, float aperture, int samples) {
    FixedAxis kernel(vertical, true);
    const float extent = vertical ? image.height : image.width;
    for (int i = 0; i < samples; ++i) {
      const float phase = 1 + center + aperture * i / (samples - 1);
      const float offset = .5f - std::lerp(previous, position, phase);
      kernel.taps_.push_back({offset * extent, 1.f / samples});
    }
    return kernel;
  }

  void draw(const Sampler& image, Pixels input, Output result) const {
    const int extent = int(vertical_ ? image.height : image.width);
    const std::ptrdiff_t stride = vertical_ ? 4 * image.width : 4;
    struct Weight { int index; float value; };
    std::vector<std::vector<Weight>> table(extent);
    for (int at = 0; at < extent; ++at) {
      auto& weights = table[at];
      auto add = [&](int index, float weight) {
        if (weight == 0) return;
        if (!weights.empty() && weights.back().index == index) weights.back().value += weight;
        else weights.push_back({index, weight});
      };
      for (const auto tap : taps_) {
        const float x = at + tap.displacement;
        if (clip_ && (x < -.5f || x > extent - .5f)) continue;
        const float u = std::clamp(std::nearbyint(x * 256) / 256, 0.f, float(extent - 1));
        const int left = int(u);
        const float right = tap.weight * (u - left);
        add(left, tap.weight - right);
        add(left + 1, right);
      }
    }
    parallelPass(image, result, [&](float x, float y, std::size_t index) {
      const int at = int(vertical_ ? y : x);
      Color sum{};
      for (const auto tap : table[at]) {
        const auto offset = std::ptrdiff_t(index) + (tap.index - at) * stride;
        for (int c = 0; c < 4; ++c) sum[c] += input[offset + c] * tap.value;
      }
      return sum;
    });
  }
};

}  // namespace qcut::transitions::ae
