#pragma once

#include "ae-blend.hpp"
#include "ae-keyframes.hpp"
#include "ae-turbulence.hpp"

namespace qcut::transitions {

class CompressionFold {
  Sampler image_;
  AEInputs inputs_;
  std::vector<std::uint8_t> field_, masked_, distorted_;
  static constexpr ae::Easing linear{.166666667, .166666667, .833333333, .833333333};

  struct Phase {
    float size, pitch, evolution, mask, scale;
  };

  static Phase at(double time, bool incoming) {
    using namespace ae;
    static const Track<1> outgoingSize{
        {0, .1, {0}, {0}, {.166666667, 0, .2, -.00056}, false, {}, {}, true},
        {.1, .3, {0}, {.15}, {.2, .0008, .833333333, .833333333}},
        {.3, .7, {.15}, {.3}, linear},
        {.7, 1.5, {.3}, {0}, linear}};
    static const Track<1> incomingSize{
        {0, .8, {0}, {.3}, {.166666667, .166666667, .2, .985066667}},
        {.8, 1.2, {.3}, {.15}, {.2, -.0016, .833333333, .833333333}},
        {1.2, 1.4, {.15}, {0}, linear}};
    static const Track<1> outgoingPitch{
        {0, .1, {4}, {10}, linear}, {.1, .3, {10}, {2}, linear}, {.3, .7, {2}, {1}, linear}};
    static const Track<1> incomingPitch{
        {.8, 1.2, {1}, {2}, linear}, {1.2, 1.4, {2}, {4}, linear}};
    static const Track<1> outgoingEvolution{{.1, 1.5, {0}, {24}, linear}};
    static const Track<1> incomingEvolution{{0, 1.4, {24}, {0}, linear}};
    static const Track<1> outgoingMask{
        {0, .1, {1}, {.926}, linear}, {.1, .7, {.926}, {.0926}, linear}};
    static const Track<1> incomingMask{
        {.8, 1.4, {.0926}, {.926}, linear}, {1.4, 1.5, {.926}, {1}, linear}};
    static const Track<1> outgoingScale{{.7, .9, {1}, {0}, linear}};
    static const Track<1> incomingScale{{.6, .8, {0}, {1}, linear}};
    const auto value = [&](const Track<1>& a, const Track<1>& b) {
      return float((incoming ? b : a).at(time)->front());
    };
    return {value(outgoingSize, incomingSize), value(outgoingPitch, incomingPitch),
            value(outgoingEvolution, incomingEvolution), value(outgoingMask, incomingMask),
            value(outgoingScale, incomingScale)};
  }

  void layer(Pixels source, Output out, Phase p, bool incoming) {
    using namespace ae;
    if (p.scale == 0) return;
    const float w = image_.width, h = image_.height;
    const float feather = std::min(w, h) / 512 + .1f;
    const auto uv = [&](float x, float y) {
      return UV{.5f + (x / w - .5f) / p.scale, .5f + (y / h - .5f) / p.scale};
    };
    const auto maskAt = [&](float x, float y) {
      const float dx = std::max(0.f, std::abs(x - .5f * w) - .5f * p.mask * w);
      const float dy = std::max(0.f, std::abs(y - .5f * h) - .5f * p.mask * h);
      return 255 * smoothStep(0, feather, feather - std::sqrt(dx * dx + dy * dy));
    };
    // A scaled matte samples the quantized vector mask before combining
    // the source with that same white layer underneath.
    if (p.scale != 1) {
      parallelPass(image_, distorted_, [&](float x, float y, std::size_t) {
        return Color{0, 0, 0, maskAt(x, y)};
      });
    }
    parallelPass(image_, masked_, [&](float x, float y, std::size_t i) {
      const auto point = uv(x, y);
      if (!point.inside()) return Color{};
      const float mask = p.scale == 1 ? maskAt(x, y) : texture(image_, distorted_, point)[3];
      const auto c = p.scale == 1 ? readColor(source, i) : texture(image_, source, point);
      const float m = std::nearbyint(mask * p.scale);
      return normal(Color{m, m, m, m}, c, m * p.scale / 255);
    });
    Turbulence{p.size, p.evolution, p.pitch, .25f, false}.draw(image_, masked_, distorted_, field_);
    parallelPass(image_, out, [&](float x, float y, std::size_t i) {
      const auto point = uv(x, y);
      const auto base = incoming ? readColor(out, i) : Color{};
      if (!point.inside()) return base;
      const auto c = p.scale == 1 ? readColor(distorted_, i) : texture(image_, distorted_, point);
      return normal(base, c, p.scale);
    });
  }

 public:
  CompressionFold(int width, int height) : image_(width, height) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double time = std::round(progress * 1e6) / 1e6 * 1.99999;
    masked_.resize(out.size());
    distorted_.resize(out.size());
    std::fill(out.begin(), out.end(), 0);
    layer(a, out, at(time, false), false);
    layer(b, out, at(time, true), true);
  }
};

}  // namespace qcut::transitions
