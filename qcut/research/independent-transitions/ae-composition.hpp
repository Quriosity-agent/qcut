#pragma once

#include "ae-blend.hpp"
#include "ae-media-layer.hpp"

namespace qcut::transitions::ae {

class Composition {
  Sampler image_;
  MediaArchive archive_;
  AEInputs inputs_;
  std::string base_;
  std::vector<std::uint8_t> plate_;
  double duration_, trim_;
  LayerStack<MediaLayer, 12> layers_;
  std::vector<MediaArchive::Texture> textures_;

  static Color samplePlate(const Sampler& size, Pixels data, UV uv) {
    // Keep snapped texel coordinates exact across non-power-of-two dimensions.
    const auto align = [](float coord, float extent) {
      return std::nearbyint(coord * extent * 256) / 256;
    };
    auto pixel = size.sampleXY(data, align(uv.u, size.width), align(uv.v, size.height));
    // The texture unit keeps four fractional bits and resolves half steps toward mid-gray.
    for (auto& value : pixel) value = std::floor(value + (value < 128 ? 17.f : 15.f) / 32);
    return pixel;
  }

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
    // Some transforms sample an already cropped, rounded RGBA8 layer.
    const bool resample = layer.postScale != 1;
    if (resample) {
      plate_.resize(out.size());
      parallelPass(image_, plate_, [&](float x, float y, std::size_t) {
        return samplePlate(*size, data, mapping.map(x / image_.width, y / image_.height));
      });
    }
    parallelPass(image_, out, [&](float x, float y, std::size_t offset) {
      Color front{};
      float weight = opacity;
      if (!paint) front = readColor(source, offset);
      if (!data.empty()) {
        const float u = x / image_.width, v = y / image_.height;
        const auto pixel = resample
            ? samplePlate(image_, plate_, {.5f + (u - .5f) / layer.postScale,
                                                .5f + (v - .5f) / layer.postScale})
            : samplePlate(*size, data, mapping.map(u, v));
        if (paint) {
          front = pixel;
          if (layer.unmultUpper > 0) {
            const float peak = std::max({front[0], front[1], front[2]});
            front[3] = std::nearbyint(std::min(255.f, peak / layer.unmultUpper));
          }
        } else {
          const float luma = pixel[0] * .299f + pixel[1] * .587f + pixel[2] * .114f;
          const float coverage = (alpha ? pixel[3] : luma) / 255;
          weight *= invert ? 1 - coverage : coverage;
        }
      }
      const auto back = readColor(out, offset);
      return composite(back, front, weight, layer.blend);
    });
  }

 public:
  Composition(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), archive_(id) {
    int layers, textures;
    archive_.record(duration_, trim_, base_, layers, textures);
    checkMedia(duration_ > 0 && duration_ <= 60 && trim_ >= 0 && trim_ < duration_ &&
               (base_ == "A" || base_ == "B" || base_ == "clear") &&
               layers > 0 && layers <= 12 && textures > 0 && textures <= 10);
    // Index all assets, but only decode layers for this output aspect.
    const float aspect = float(width) / height;
    std::array<bool, 10> used{};
    for (int i = 0; i < layers; ++i) {
      auto layer = MediaLayer::parse(archive_, textures);
      if (aspect < layer.minVisible || aspect >= layer.maxVisible) continue;
      if (layer.texture >= 0) used[layer.texture] = true;
      layers_.append(std::move(layer));
    }
    checkMedia(!layers_.visible().empty() && std::count(used.begin(), used.end(), true) <= 4);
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
