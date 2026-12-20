#pragma once

#include "ae-animated-window.hpp"
#include "ae-brightness.hpp"
#include "ae-deep-glow.hpp"
#include "ae-graph-motion.hpp"
#include "ae-media-layer.hpp"
#include "ae-wave.hpp"
#include "ae-plate-key.hpp"
#include "ae-vignette.hpp"
#include "render-graph.hpp"

namespace qcut::transitions::ae {

struct MediaGroup {
  std::string base;
  std::vector<MediaLayer> layers;

  void read(MediaArchive& archive, int count, int textures, float aspect,
            std::array<bool, 10>& used) {
    checkMedia(count >= 0 && count <= 12);
    for (int i = 0; i < count; ++i) {
      auto layer = MediaLayer::parse(archive, textures);
      if (aspect < layer.minVisible || aspect >= layer.maxVisible) continue;
      if (layer.texture >= 0) used[layer.texture] = true;
      layers.push_back(std::move(layer));
    }
  }

  void initialize(Pixels a, Pixels b, Output out) const {
    if (base == "A" || base == "B") {
      const auto image = base == "A" ? a : b;
      std::copy(image.begin(), image.end(), out.begin());
      return;
    }
    std::fill(out.begin(), out.end(), base == "white" ? 255 : 0);
    if (base == "black") {
      for (std::size_t i = 3; i < out.size(); i += 4) out[i] = 255;
    }
  }
};

class CompositionGraph {
  struct Operation {
    std::size_t index;
    bool masked;
    void validate(bool second) const { checkMedia(second && !masked); }
    void validateMasked() const { checkMedia(masked); }
  };
  using Graph = RenderGraph<Operation, 24, 6>;
  struct Node {
    std::string op, mode;
    double start, stop, origin, rate;
    std::optional<AnimatedWindow> window;
    MediaGroup group;
    PlateKey key;
    Vignette vignette;
    AnimatedValue amount, vertical;
    float aperture = 0, center = 0;
    int minimum = 0, maximum = 0;
    float smoothing = 0;
    float quality = 1, threshold = .64f, radius = 288;
    BlendMode blend = BlendMode::Normal;
    bool alpha = false, invert = false;
  };
  std::vector<Node> nodes_;
  std::optional<Graph::Plan> plan_;
  std::array<std::vector<std::uint8_t>, Graph::surfaces> frames_;
  std::vector<std::uint8_t> crop_, scratch_;
  WaveEffect wave_;
  DeepGlow glow_;

  static void blend(const Sampler& image, const Node& node, Pixels back, Pixels front,
                    Pixels mask, Output out, double time) {
    const float weight = node.amount.at(time);
    parallelPass(image, out, [&](float, float, std::size_t offset) {
      float factor = weight;
      if (!mask.empty()) {
        const auto p = readColor(mask, offset);
        const float v = (node.alpha ? p[3] : .299f * p[0] + .587f * p[1] + .114f * p[2]) / 255;
        factor *= node.invert ? 1 - v : v;
      }
      return composite(readColor(back, offset), readColor(front, offset), factor, node.blend);
    });
  }

 public:
  void read(MediaArchive& archive, int count, int textures, float aspect,
            std::array<bool, 10>& used) {
    checkMedia(count > 0 && count <= 24);
    Graph graph;
    auto output = Graph::a;
    int layers = 0;
    for (int i = 0; i < count; ++i) {
      auto& node = nodes_.emplace_back();
      Graph::Image a, b;
      int matte;
      archive.record(node.op, a.index, b.index, matte, node.start, node.stop, node.origin, node.rate);
      checkMedia(matte >= -1 && node.start >= 0 && node.stop >= node.start && node.stop <= 60 &&
                 std::abs(node.origin) <= 60 && std::abs(node.rate) <= 32);
      bool masked = false;
      if (node.op == "layers") {
        int n;
        auto& base = node.group.base;
        archive.record(base, n);
        checkMedia(base == "clear" || base == "white" || base == "black" || base == "A" || base == "B");
        node.group.read(archive, n, textures, aspect, used);
        layers += n;
        checkMedia(layers <= 64);
      } else if (node.op == "pin-left") {
        node.amount.read(archive, -16, .999);
        node.vertical.read(archive, -16, .999);
      } else if (node.op == "window") {
        node.window.emplace().read(archive);
      } else if (node.op == "blend") {
        std::string mode;
        archive.record(mode, node.mode);
        node.blend = parseBlend(mode);
        checkMedia(node.mode == "none" || node.mode == "alpha" || node.mode == "luma" ||
                   node.mode == "inverse-alpha" || node.mode == "inverse-luma");
        masked = node.mode != "none";
        node.alpha = node.mode.ends_with("alpha");
        node.invert = node.mode.starts_with("inverse-");
        node.amount.read(archive, 0, 1);
      } else if (node.op == "tone") {
        checkMedia(a.index == b.index);
      } else if (node.op == "vignette") {
        auto& v = node.vignette;
        archive.record(v.tint[0], v.tint[1], v.tint[2], v.midpoint, v.rounding, v.feather);
        for (auto c : v.tint) checkMedia(c >= 0 && c <= 255);
        checkMedia(a.index == b.index && v.midpoint >= 0 && v.midpoint <= 1 &&
                   v.rounding >= 0 && v.rounding <= 1 && v.feather >= 0 && v.feather <= 1);
        node.amount.read(archive, 0, 1);
      } else if (node.op == "soft-key") {
        auto& key = node.key;
        archive.record(key.lower, key.upper, key.edge, key.intensity);
        checkMedia(a.index == b.index && key.lower >= 0 && key.upper > key.lower && key.upper <= 1 &&
                   key.edge > 0 && key.edge <= 1 && key.intensity >= 0 && key.intensity <= 1);
      } else if (node.op == "neutral-key" || node.op == "smooth-neutral-key") {
        checkMedia(a.index == b.index);
        archive.record(node.invert);
        if (node.op == "smooth-neutral-key") {
          node.op = "neutral-key";
          archive.record(node.smoothing);
          checkMedia(node.smoothing >= 0 && node.smoothing <= 1);
        }
      } else if (node.op == "zoom-blur") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 1);
      } else if (node.op == "shutter-x") {
        archive.record(node.aperture, node.center, node.minimum, node.maximum);
        checkMedia(a.index == b.index && node.minimum >= 2 && node.minimum <= node.maximum &&
                   node.maximum <= 256 && node.aperture >= 0 && node.aperture <= 2 &&
                   std::abs(node.center) <= 1);
        node.amount.read(archive, -16, 16);
        node.vertical.read(archive, -16, 16);
      } else if (node.op == "glow") {
        archive.record(node.quality, node.threshold, node.radius);
        checkMedia(node.threshold >= 0 && node.threshold <= 1 && node.radius >= 0 && node.radius <= 2000);
        checkMedia(a.index == b.index && node.quality >= .5f && node.quality <= 1);
        node.amount.read(archive, 0, 8);
      } else if (node.op == "brightness") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, -1, 1);
      } else if (node.op == "displace") {
        node.amount.read(archive, -2, 2);
        node.vertical.read(archive, -2, 2);
      } else {
        checkMedia(node.op == "wave");
        archive.record(node.mode);
        checkMedia(node.mode == "water" || node.mode == "fire" || node.mode == "smoke" ||
                   node.mode == "caustics");
        masked = true;
      }
      const Operation op{nodes_.size() - 1, masked};
      output = matte < 0 ? graph.add(op, a, b) : graph.addMasked(op, a, b, {std::size_t(matte)});
    }
    plan_ = graph.compile(output);
    checkMedia(plan_->steps().size() == nodes_.size());
  }

  template<class Draw>
  void render(const Sampler& image, Pixels a, Pixels b, Output out, double time, Draw draw) {
    std::array<Pixels, Graph::surfaces> inputs{a, b};
    const auto steps = plan_->steps();
    for (const auto& step : steps) {
      const auto& node = nodes_[step.op.index];
      const Pixels back = inputs[step.input], front = inputs[step.other];
      const Pixels mask = step.op.masked ? inputs[step.mask] : Pixels{};
      Output target = out;
      // An earlier stage may reuse the final slot. Only the last one writes to the caller.
      if (&step != &steps.back()) {
        auto& buffer = frames_[step.output];
        buffer.resize(out.size());
        target = buffer;
      }
      const double local = (time - node.origin) * node.rate;
      if (time < node.start || time >= node.stop) {
        std::copy(back.begin(), back.end(), target.begin());
      } else if (node.op == "pin-left") {
        const float top = node.amount.at(local), bottom = node.vertical.at(local);
        parallelPass(image, target, [&](float x, float y, std::size_t index) {
          const float v = y / image.height;
          const float left = std::lerp(top, bottom, v);
          // Invert a trapezoid whose right edge remains anchored at x = 1.
          const UV uv{(x / image.width - left) / (1 - left), v * (1 - bottom) / (1 - left)};
          if (!uv.inside()) return readColor(back, index);
          return normal(readColor(back, index), texture(image, front, uv));
        });
      } else if (node.window) {
        std::copy(back.begin(), back.end(), target.begin());
        node.window->draw(image, front, target, local, crop_, scratch_);
      } else if (node.op == "blend") {
        blend(image, node, back, front, mask, target, local);
      } else if (node.op == "brightness") {
        adjustBrightness(image, back, target, node.amount.at(local));
      } else if (node.op == "vignette") {
        node.vignette.apply(image, back, target, node.amount.at(local));
      } else if (node.op == "tone") {
        parallelPass(image, target, [&](float, float, std::size_t i) {
          const float y = .299f * back[i] + .587f * back[i + 1] + .114f * back[i + 2];
          return Color{y, y, y, 255};
        });
      } else if (node.op == "soft-key") {
        scratch_.resize(target.size());
        node.key.soft(image, back, target, scratch_);
      } else if (node.op == "neutral-key") {
        PlateKey::smoothKey(image, back, target, scratch_, node.invert, node.smoothing);
      } else if (node.op == "shutter-x") {
        auto shutter = MotionBlur::slide(node.amount.at(local), node.vertical.at(local),
                                         node.aperture, node.center, node.minimum, node.maximum);
        shutter.draw(image, back, target);
      } else if (node.op == "zoom-blur") {
        MotionBlur{.zoomAmount = node.amount.at(local)}.draw(image, back, target);
      } else if (node.op == "glow") {
        glow_.apply(image, back, target, node.amount.at(local), node.quality, node.threshold, node.radius);
      } else if (node.op == "displace") {
        const auto dx = node.amount.at(local), dy = node.vertical.at(local);
        parallelPass(image, target, [&](float x, float y, std::size_t offset) {
          return displace(image, back, readColor(front, offset), x, y, dx, dy);
        });
      } else if (node.op == "wave") {
        wave_.render(image, back, front, mask, target, local, node.mode);
      } else {
        draw(node.group, back, front, target, local);
      }
      inputs[step.output] = target;
    }
  }
};

}  // namespace qcut::transitions::ae
