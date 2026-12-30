#pragma once

#include "ae-media-layer.hpp"
#include "ae-split-slide.hpp"

namespace qcut::transitions::ae {

struct SlideChain {
  struct Plate {
    const Sampler& size;
    Pixels pixels;
  };
  struct Pose {
    float scale, pan, center, step;
  };
  Pose a, b;
  float radius, bulge, gain;

  static Pose sample(const SplitSlide::Plane& plane, double time, bool incoming) {
    // Subtract the previous shutter position before narrowing to a shader uniform.
    const double shift = plane.travel.value(time);
    const double step = std::clamp(shift - plane.travel.value(time - 1. / 32), -.5, .5);
    return {plane.scale.at(time), float(incoming ? shift - 1 : shift), float(.5 + shift),
            float(incoming ? step : -step)};
  }

  static bool plainAdd(const MediaLayer& layer, double local) {
    return layer.texture >= 0 && layer.source == "image" && layer.crop == "stretch" &&
           layer.blend == BlendMode::Add && layer.filter.kind == LayerFilter::Kind::None &&
           !layer.motion && layer.opacity(local) == 1 && layer.postScale == 1 &&
           layer.scale == 1 && layer.unmultUpper == 0 && layer.variants.empty() &&
           !layer.mirror && layer.shift == 0 && layer.zoom == std::array{1., 1., 1.};
  }

  bool render(const Sampler& image, Pixels first, Pixels second, Plate plate, Output out) const;

  template<class Nodes, class Steps, class Fetch>
  static bool tryRender(const Nodes& nodes, Steps steps, const Sampler& image, Pixels first,
                        Pixels second, Output out, double time, Fetch fetch) {
    constexpr std::array<std::string_view, 5> ops{
        "split-slide", "layers", "gamma-blur-xy", "uniform-bulge", "exposure"};
    if (steps.size() != ops.size() || steps[0].input != 0 || steps[0].other != 1) return false;
    std::array<double, ops.size()> local;
    for (std::size_t i = 0; i < ops.size(); ++i) {
      const auto& step = steps[i];
      const auto& node = nodes[step.op.index];
      if (node.op != ops[i] || step.op.masked || time < node.start || time >= node.stop) return false;
      if (i && (step.input != steps[i - 1].output || step.other != step.input)) return false;
      local[i] = (time - node.origin) * node.rate;
    }
    const auto& group = nodes[steps[1].op.index].group;
    if (group.base != "A" || group.layers.size() != 1 || !plainAdd(group.layers[0], local[1]))
      return false;
    const auto& slide = *nodes[steps[0].op.index].slide;
    const auto amount = [&](std::size_t i) { return nodes[steps[i].op.index].amount.at(local[i]); };
    const SlideChain chain{sample(slide.a, local[0], false), sample(slide.b, local[0], true),
                           std::floor(amount(2)), amount(3), std::exp2(amount(4) / 2.2f)};
    return chain.render(image, first, second, fetch(group.layers[0], local[1]), out);
  }
};

}  // namespace qcut::transitions::ae
