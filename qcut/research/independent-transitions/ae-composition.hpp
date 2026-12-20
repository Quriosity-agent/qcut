#pragma once

#include "ae-blend.hpp"
#include "ae-media-layer.hpp"

namespace qcut::transitions::ae {

class Composition {
  Sampler image_;
  MediaArchive archive_;
  AEInputs inputs_;
  std::string base_;
  double duration_, trim_;
  LayerStack<MediaLayer, 8> layers_;
  std::vector<MediaArchive::Texture> textures_;

  void draw(const MediaLayer& layer, Pixels a, Pixels b, Output out, double time) {
    const float opacity = layer.opacity(time);
    if (opacity == 0) return;
    const bool paint = layer.source == "image", alpha = layer.matte.ends_with("alpha");
    const bool invert = layer.matte.starts_with("inverse-");
    const auto source = layer.source == "A" ? a : b;
    Pixels data;
    const Sampler* size = &image_;
    if (layer.texture >= 0) {
      auto& tex = textures_[layer.texture];
      size = &tex.size;
      data = archive_.fetch(tex, layer.frame(time, int(tex.frames.size())));
    }
    const LayerMapping mapping(layer, image_, *size, time);
    pass(image_, out, [&](float x, float y, std::size_t offset) {
      Color front{};
      float weight = opacity;
      if (!paint) front = readColor(source, offset);
      if (!data.empty()) {
        const auto uv = mapping.map(x / image_.width, y / image_.height);
        const auto pixel = quantize(texture(*size, data, uv));
        if (paint) {
          front = pixel;
        } else {
          const float luma = pixel[0] * .299f + pixel[1] * .587f + pixel[2] * .114f;
          const float coverage = (alpha ? pixel[3] : luma) / 255;
          weight *= invert ? 1 - coverage : coverage;
        }
      }
      const auto back = readColor(out, offset);
      return normal(back, front, weight);
    });
  }

 public:
  Composition(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), archive_(id) {
    int layers, textures;
    archive_.record(duration_, trim_, base_, layers, textures);
    checkMedia(duration_ > 0 && duration_ <= 60 && trim_ >= 0 && trim_ < duration_ &&
               (base_ == "A" || base_ == "B" || base_ == "clear") &&
               layers > 0 && layers <= 8 && textures > 0 && textures <= 4);
    for (int i = 0; i < layers; ++i) layers_.append(MediaLayer::parse(archive_, textures));
    for (int i = 0; i < textures; ++i) textures_.push_back(archive_.readTexture());
    archive_.finishIndex();
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double time = std::round(progress * 1e6) / 1e6 * (duration_ - trim_);
    if (base_ == "clear") {
      std::fill(out.begin(), out.end(), 0);
    } else {
      const auto background = base_ == "B" ? b : a;
      std::copy(background.begin(), background.end(), out.begin());
    }
    for (const auto& layer : layers_.visible()) draw(layer, a, b, out, time);
  }
};

}  // namespace qcut::transitions::ae
