#pragma once

#include "ae-blend.hpp"
#include "ae-blur.hpp"
#include "ae-layers.hpp"
#include "circle-matte.hpp"
#include "circle-split-animation.hpp"

namespace qcut::transitions {

struct CircleLayer {
  bool inputB;
  bool masked;
  float offset;
};

struct CircleStack {
  std::array<CircleLayer, 4> layers{};
  std::size_t count = 0;

  std::span<const CircleLayer> visible() const { return {layers.data(), count}; }

  CircleStack(const CircleSplitParameters& p, bool opaque) {
    if (!p.incoming || !opaque) layers[count++] = {false, false, p.offset};
    if (p.incoming) layers[count++] = {true, false, p.offsetB};
    if (p.outgoing) layers[count++] = {false, true, 0};
    if (p.incoming && p.overlay) layers[count++] = {true, true, 0};
  }
};

#ifdef QCUT_METAL_CIRCLE
bool renderCircleMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                       Pixels matte, const CircleSplitParameters& p, const CircleStack& stack);
#endif

class CircleSplit {
  Sampler image_;
  CircleSplitAnimation animation_;
  AEInputs inputs_;
  std::vector<std::uint8_t> matte_, scratch_;

  void draw(Output out, CircleLayer layer, float degrees, bool first) const {
    const float w = image_.width, h = image_.height;
    const ae::Rotation rotation(degrees);
    for (std::size_t y = 0; y < image_.height; ++y) {
      for (std::size_t x = 0; x < image_.width; ++x) {
        const auto i = y * image_.width + x;
        const float px = x + 0.5f, py = y + 0.5f;
        Color color{};
        if (layer.masked) {
          if (!matte_[i]) continue;
          const auto uv = rotation.inverse(image_, px, py);
          if (!uv.inside()) continue;
          color = ae::applyMatte(ae::quantize(ae::texture(image_, scratch_, uv)), matte_[i]);
        } else {
          color = ae::texture(image_, scratch_, {ae::mirror(px / w - layer.offset), py / h});
        }
        if (!first) color = ae::straightMix(readColor(out, 4 * i), ae::quantize(color));
        storeColor(out, 4 * i, color);
      }
    }
  }

 public:
  CircleSplit(std::size_t width, std::size_t height)
      : image_(width, height), matte_(CircleMatte::rasterize(image_)) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    const auto p = animation_.sample(progress);
    const bool opaque = inputs_.prepare(a, b);
    if (opaque && !p.overlay) {
      std::copy(b.begin(), b.end(), out.begin());
      return;
    }
    const CircleStack stack(p, opaque);
#ifdef QCUT_METAL_CIRCLE
    if (renderCircleMetal(image_, a, b, out, matte_, p, stack)) return;
#endif
    scratch_.resize(out.size());
    bool first = true;
    for (const auto& layer : stack.visible()) {
      const auto source = layer.inputB ? b : a;
      if (layer.masked) ae::angular(image_, source, scratch_, p.radial);
      else ae::horizontal(image_, source, scratch_, int(p.gaussian));
      draw(out, layer, p.spin, first);
      first = false;
    }
  }
};

}  // namespace qcut::transitions
