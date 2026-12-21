#pragma once

#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "ae-motion.hpp"
#include "band-slide-animation.hpp"

namespace qcut::transitions {

struct BandLayer {
  ae::RowMask rows;
  ae::Shutter shutter;
  bool inputB, inverted;
};

using BandStack = ae::LayerStack<BandLayer, 6>;

inline BandStack bandLayers(std::size_t height, const BandSlideParameters& p) {
  const auto mask = [height](std::size_t band, bool incoming) {
    if (band == 0) return ae::RowMask::between(height, 0, 0.3, !incoming);
    if (band == 1) return ae::RowMask::between(height, 0.298, 0.702);
    return ae::RowMask::between(height, 0.7, 1);
  };
  BandStack stack;
  for (std::size_t i = 0; i < (p.outgoing ? 6u : 3u); ++i) {
    const auto& m = p.bands[i];
    const ae::Shutter shutter(m.position, m.previousPosition, m.anchor, m.previousAnchor, 0.75, 1.8);
    const bool incoming = i < 3;
    stack.append({mask(i % 3, incoming), shutter, incoming, i % 3 == 1});
  }
  return stack;
}

#ifdef QCUT_METAL_BANDS
bool renderBandsMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                      const BandSlideParameters& p, const BandStack& stack);
#endif

class BandSlide {
  Sampler image_;
  ae::RasterGrid grid_;
  AEInputs inputs_;
  BandSlideAnimation animation_;
  std::vector<std::uint8_t> scratch_;

 public:
  BandSlide(std::size_t width, std::size_t height) : image_(width, height), grid_(image_) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const auto p = animation_.sample(progress);
    const auto stack = bandLayers(image_.height, p);
#ifdef QCUT_METAL_BANDS
    if (renderBandsMetal(image_, a, b, out, p, stack)) return;
#endif
    const ae::Placement placement{p.x, p.y, p.scale};
    const auto map = [&](float x, float y) {
      return placement.inverse(x / image_.width, y / image_.height);
    };
    ae::pass(image_, out, [&](float x, float y, std::size_t) {
      return p.base ? ae::texture(image_, b, map(x, y)) : Color{};
    });
    scratch_.resize(out.size());
    for (const auto& layer : stack.visible()) {
      const auto rows = layer.rows;
      if (rows.begin == rows.end) continue;
      std::fill(scratch_.begin(), scratch_.end(), 0);
      ae::horizontalMotion(image_, grid_, layer.inputB ? b : a, scratch_, rows,
                           layer.shutter, layer.inverted, layer.inputB);
      for (std::size_t y = 0; y < image_.height; ++y) {
        const float row = map(0, y + 0.5f).v * image_.height;
        if (row < rows.begin - 0.5f || row > rows.end + 0.5f) continue;
        for (std::size_t x = 0; x < image_.width; ++x) {
          const auto i = 4 * (y * image_.width + x);
          const auto front = ae::texture(image_, scratch_, map(x + 0.5f, y + 0.5f));
          storeColor(out, i, ae::normal(readColor(out, i), front));
        }
      }
    }
  }
};

}  // namespace qcut::transitions
