#pragma once

#include "ae-blend.hpp"
#include "ae-blur.hpp"
#include "ae-layers.hpp"
#include "smoke-animation.hpp"
#include <vector>

namespace qcut::transitions {

#ifdef QCUT_METAL_SMOKE
bool renderSmokeMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                      const SmokeParameters& parameters);
#endif

class Smoke {
  Sampler image_;
  SmokeAnimation animation_;
  AEInputs layers_;
  std::vector<std::uint8_t> radial_, wave_;

  Color warp(float x, float y, float amplitude) const {
    const float width = image_.width, height = image_.height;
    // The scene enables the high-quality nine-tap pattern. A tap beyond
    // an edge contributes transparent black and still counts in the mean.
    static constexpr float offsets[][2] = {
        {0, 0}, {0.32f, 0.24f}, {-0.24f, 0.32f}, {-0.32f, -0.24f}, {0.24f, -0.32f},
        {0.39f, 0.52f}, {-0.52f, 0.39f}, {-0.39f, -0.52f}, {0.52f, -0.39f}};
    Color total{};
    for (const auto& tap : offsets) {
      const float px = x + tap[0], py = y + tap[1];
      const float edge = std::min({px, py, width - px, height - py});
      if (edge < 0) continue;
      const float strength = std::min(amplitude, edge / 1.2f);
      const float row = py - strength * std::sin(6.283185307f * ae::fraction(px / 450));
      ae::accumulate(total, image_.sample(radial_, px / width, row / height));
    }
    for (float& channel : total) channel /= 9;
    return total;
  }

 public:
  Smoke(std::size_t width, std::size_t height) : image_(width, height) {}

  static bool supports(std::string_view id) { return id == "smoke"; }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    const auto p = animation_.sample(progress);
    layers_.prepare(a, b);
#ifdef QCUT_METAL_SMOKE
    if (renderSmokeMetal(image_, a, b, out, p)) return;
#endif
    radial_.resize(out.size());
    wave_.resize(out.size());
    ae::pass(image_, radial_, [&](float x, float y, std::size_t) {
      return ae::zoom(image_, a, x / image_.width, y / image_.height, p.zoomBlur);
    });
    ae::pass(image_, wave_, [&](float x, float y, std::size_t) { return warp(x, y, p.wavePixels); });
    const ae::Placement placement{0.5f, p.positionY, p.scale};
    ae::pass(image_, out, [&](float x, float y, std::size_t i) {
      const auto uv = placement.inverse(x / image_.width, y / image_.height);
      const Color base = readColor(b, i);
      if (!uv.inside()) return base;
      return ae::normal(base, image_.sample(wave_, uv.u, uv.v), p.opacity);
    });
    if (p.exposure > 0) {
      const float gain = std::exp2(p.exposure / 2.2f);
      for (std::size_t i = 0; i < out.size(); i += 4) {
        Color color = readColor(out, i);
        for (unsigned c = 0; c < 3; ++c) color[c] *= gain;
        storeColor(out, i, color);
      }
    }
  }
};

}  // namespace qcut::transitions
