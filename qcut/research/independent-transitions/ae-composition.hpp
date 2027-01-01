#pragma once

#include "ae-blend.hpp"
#include "ae-prism.hpp"
#include "ae-layers.hpp"
#include "ae-sharpen.hpp"
#include "ae-gaussian.hpp"
#include "ae-composition-clock.hpp"
#include "ae-composition-graph.hpp"
#include "ae-shutter-projection.hpp"
#include "sampling-rgba8.hpp"
#include <cstring>

namespace qcut::transitions::ae {

class Composition {
  Sampler image_;
  double step_;
  MediaArchive archive_;
  AEInputs inputs_;
  MediaGroup group_;
  std::optional<CompositionGraph> graph_;
  std::vector<std::uint8_t> plate_;
  std::vector<std::uint8_t> scratch_;
  double duration_, trim_;
  std::vector<MediaArchive::Texture> textures_;

  void restoreTextureCut() {
    if (group_.base != "clear" || group_.layers.size() < 2) return;
    auto& a = group_.layers[0];
    auto& b = group_.layers[1];
    if (a.source != "A" || b.source != "B" || a.stop != b.start || a.stop <= a.start) return;

    // These packs flattened a single blend into two half-open layers. Both
    // texture slots are bound on the shared tick, with the source over the base.
    const auto id = archive_.preset(), hash = archive_.version();
    const bool sourceA =
        (id == "ae-bamboo-leaves" && hash == "a6c9af7926ba3f97fade35cf442475c4") ||
        (id == "ae-tide" && hash == "b77e37a18f3585abd53dead53f534075") ||
        (id == "ae-newspaper" && hash == "20a372116c0d8ced39315cffbe3d198f");
    const bool sourceB = id == "ae-flame-burst" && hash == "6c223a9f7f1216650392eddb33ea47c1";
    if (!sourceA && !sourceB) return;
    a.stop = std::nextafter(a.stop, std::numeric_limits<double>::infinity());
    if (sourceA) std::swap(a, b);
  }

  Pixels fetch(const MediaLayer& layer, double time) {
    auto& tex = textures_[layer.texture];
    return archive_.fetch(tex, layer.frame(time, int(tex.frames.size())));
  }

  // One output column or row of an upright plate and the texels its filter touches.
  struct AxisTap {
    float uv;
    std::size_t first, last;
  };

  // Uses samplePlate's coordinate snapping, so a texel-centred tap has first == last.
  template<class Map>
  static std::vector<AxisTap> axisTaps(std::size_t count, std::size_t extent, Map map) {
    std::vector<AxisTap> taps(count);
    for (std::size_t i = 0; i < count; ++i) {
      const float uv = map((i + .5f) / count);
      const float at = plateCoordinate(uv, extent) - .5f;
      const float texel = std::min(float(extent - 1), std::max(0.f, at));
      taps[i] = {uv, std::size_t(texel), std::size_t(std::ceil(texel))};
    }
    return taps;
  }

  // Composites one unfiltered RGBA8 texel. The two shortcuts are exact cases of normal().
  static void placeTexel(Output out, std::size_t offset, const std::uint8_t* texel,
                         float opacity, BlendMode blend) {
    auto* target = out.data() + offset;
    if (blend == BlendMode::Normal) {
      if (texel[3] == 0) {
        // Hidden layer RGB is dropped, and so is RGB below a transparent backing.
        if (target[3] == 0) std::fill_n(target, 3, 0);
        return;
      }
      if (texel[3] == 255 && opacity == 1) {
        std::copy_n(texel, 4, target);
        return;
      }
    }
    storeColor(out, offset, composite(readColor(out, offset), readColor({texel, 4}, 0), opacity, blend));
  }

  void drawInput(Pixels source, Output out, float opacity, BlendMode blend) const {
    parallelRows<16384>(image_, [&](std::size_t begin, std::size_t end) {
      for (std::size_t i = begin * image_.width * 4; i < end * image_.width * 4; i += 4)
        placeTexel(out, i, source.data() + i, opacity, blend);
    });
  }

  // Without rotation u depends only on x and v only on y. Identical texels under the
  // bilinear footprint filter to themselves; everything else still uses samplePlate.
  void drawUpright(const Sampler& size, Pixels data, const LayerMapping& mapping, bool clip,
                   Output out, float opacity, BlendMode blend) const {
    // The v1 archive stores the packed video as RGBA without a layout tag.
    const bool packedSeam = archive_.preset() == "ae-airplane-ascent" &&
        archive_.version() == "57db151e13d45720fcac6203ba5c2e13" && image_.width > size.width;
    const auto columns = axisTaps(image_.width, size.width, [&](float u) { return mapping.map(u, .5f).u; });
    const auto rows = axisTaps(image_.height, size.height, [&](float v) { return mapping.map(.5f, v).v; });
    parallelRows<16384>(image_, [&](std::size_t begin, std::size_t end) {
      constexpr std::array<std::uint8_t, 4> clear{};
      for (std::size_t y = begin; y < end; ++y) {
        const auto* top = data.data() + rows[y].first * size.width * 4;
        const auto* bottom = data.data() + rows[y].last * size.width * 4;
        for (std::size_t x = 0; x < image_.width; ++x) {
          const auto offset = (y * image_.width + x) * 4;
          const UV uv{columns[x].uv, rows[y].uv};
          if (clip && !uv.inside()) {
            placeTexel(out, offset, clear.data(), opacity, blend);
            continue;
          }
          if (packedSeam && uv.u >= 0 && uv.u <= 1 &&
              (uv.u * size.width < .5f || uv.u * size.width > size.width - .5f)) {
            const auto pixel = samplePackedEdge(size, data, uv);
            storeColor(out, offset, composite(readColor(out, offset), pixel, opacity, blend));
            continue;
          }
          const auto left = columns[x].first * 4, right = columns[x].last * 4;
          const auto same = [&](const std::uint8_t* texel) { return std::memcmp(top + left, texel, 4) == 0; };
          if (same(top + right) && same(bottom + left) && same(bottom + right)) {
            placeTexel(out, offset, top + left, opacity, blend);
          } else {
            storeColor(out, offset, composite(readColor(out, offset), samplePlate(size, data, uv), opacity, blend));
          }
        }
      }
    });
  }

#ifdef QCUT_METAL_AE_MOTION
  bool projectOverlay(const MediaLayer& layer, const Sampler& texture, Pixels data,
                      Output out, double time) const {
    const auto& motion = layer.motion;
    const double aspect = double(image_.width) / image_.height;
    const double distance = aspect / std::tan(39.6 * std::numbers::pi / 360);
    const float fovy = std::atan(1 / distance) * 360 / std::numbers::pi;
    const float angle = fovy * std::numbers::pi / 360;
    ShutterProjection camera;
    camera.projection = inversePanelProjection(std::cos(angle) / std::sin(angle), float(aspect));
    camera.twoSided = 1;
    camera.taps = 1;
    const float width = motion ? motion->width : 1, height = motion ? motion->height : 1;
    const float scale = motion ? motion->scale.at(time) : 1;
    const float half = motion ? motion->angle.at(time) * std::numbers::pi / 360 : 0;
    const float z = std::sin(half), cosine = 1 - 2 * z * z, sine = 2 * z * std::cos(half);
    // Parent translation rounds in the 1080-unit design square before projection.
    const float x = motion ? (motion->panX.at(time) + .5) * 1080 : 540;
    const float y = motion ? (motion->panY.at(time) + .5) * 1080 : 540;
    auto& frame = camera.frames.front();
    frame.right = {scale * cosine * width * float(aspect), -scale * sine * width * float(aspect), 0, 0};
    frame.up = {scale * sine * height, scale * cosine * height, 0, 0};
    frame.center = {float((x / 540. - 1) * aspect), float(1 - y / 540.), -float(distance), 1};
    return camera.metal(texture, data, image_, out, out);
  }
#endif

  void draw(const MediaLayer& layer, Pixels a, Pixels b, Output out, double time, const MediaGroup& group) {
    const bool isolated = group.base == "clear" && group.layers.size() == 1;
    const float opacity = layer.opacity(time);
    if (opacity == 0 || (layer.motion && layer.motion->scale.at(time) < .0001f)) return;
    const auto& filter = layer.filter;
    const float amount = filter.sample(time);
    if (filter.kind == LayerFilter::Kind::Prism) {
      if (amount == 0) return;
      const RadialPrism prism(amount);
      plate_.assign(out.begin(), out.end());
      parallelPass(image_, out, [&](float x, float y, std::size_t) {
        return prism.sample(image_, plate_, x, y);
      });
      return;
    }
    if (filter.kind == LayerFilter::Kind::Gaussian) {
      if (amount <= .01f) return;
      GaussianBlur blur(image_, amount);
      const auto& size = blur.size;
      plate_.resize(size.width * size.height * 4);
      scratch_.resize(plate_.size());
      parallelPass(size, plate_, [&](float x, float y, std::size_t) {
        return samplePlate(image_, out, {x / size.width, y / size.height});
      });
      blur.apply(image_, amount, plate_, scratch_);
      parallelPass(image_, out, [&](float x, float y, std::size_t) {
        return samplePlate(size, plate_, {x / image_.width, y / image_.height});
      });
      return;
    }
    if (filter.kind == LayerFilter::Kind::Rotate) {
      if (amount == 0) return;
      const Rotation rotation(amount);
      plate_.assign(out.begin(), out.end());
      parallelPass(image_, out, [&](float x, float y, std::size_t) {
        const auto uv = rotation.inverse(image_, x, y);
        return samplePlate(image_, plate_, {mirror(uv.u), mirror(uv.v)});
      });
      return;
    }
    const Rotation spin(filter.spin * amount);
    const float gain = filter.kind == LayerFilter::Kind::Exposure ? std::exp2(amount / 2.2f) : 1;
    const float cx = .5f * image_.width, cy = .5f * image_.height;
    const float softness = (filter.feather * 300 + .001f) * std::min(cx, cy) / 360;
    const float radius = (std::hypot(cx, cy) + softness) * (1 - amount);
    const bool paint = layer.source == "image", alpha = layer.matte.ends_with("alpha");
    const bool invert = layer.matte.starts_with("inverse-");
    const auto source = layer.source == "A" ? a : b;
    if (!paint && layer.texture < 0 && filter.kind == LayerFilter::Kind::None) {
      drawInput(source, out, opacity, layer.blend);
      return;
    }
    const auto circle = [&](float x, float y, std::size_t offset) {
      auto pixel = readColor(source, offset);
      const float d = std::hypot(x - cx, y - cy);
      const float edge = std::min(d, softness);
      const float t = d == 0 ? float(radius > 0) : 1 - smoothStep(radius - edge, radius + edge, d);
      for (auto& c : pixel) c = std::nearbyint(c * t);
      return pixel;
    };
    if (filter.spin != 0) {
      // The circular matte is rasterized before the rotating layer is sampled.
      plate_.resize(out.size());
      parallelPass(image_, plate_, circle);
    }
    Pixels data;
    const Sampler* size = &image_;
    if (layer.texture >= 0) {
      auto& tex = textures_[layer.texture];
      size = &tex.size;
      if (layer.crop == "split") checkMedia(size->width % 2 == 0);
      data = fetch(layer, time);
    }
#ifdef QCUT_METAL_AE_MOTION
    if (!isolated && opacity == 1 && layer.cameraOverlay(time) &&
        projectOverlay(layer, *size, data, out, time)) return;
#endif
    const LayerMapping mapping(layer, image_, *size, time);
    const bool clip = layer.crop == "fit" || layer.crop == "fit-adaptive" || layer.crop == "cover-clip" || layer.motion.has_value();
    // A projected video can sample RGB under zero alpha next to a covered texel.
    // Blending it onto clear here would erase that color before projection.
    if (isolated && paint && (opacity < 1 || group.videoPlate) && layer.blend == BlendMode::Normal &&
        filter.kind == LayerFilter::Kind::None && !layer.motion && !mapping.split &&
        layer.postScale == 1 && layer.unmultUpper == 0) {
      parallelPass(image_, out, [&](float x, float y, std::size_t) {
        const auto uv = mapping.map(x / image_.width, y / image_.height);
        if (clip && !uv.inside()) return Color{};
        auto pixel = rgba8::sampleXY(*size, data, uv.u * size->width, uv.v * size->height);
        for (auto& c : pixel) c = rgba8::toByte(c * opacity);
        return pixel;
      });
      return;
    }
    if (paint && filter.kind == LayerFilter::Kind::None && !layer.motion &&
        !layer.projectedSequence && !mapping.split && mapping.rotation % 180 == 0 &&
        layer.postScale == 1 && layer.unmultUpper == 0) {
      drawUpright(*size, data, mapping, clip, out, opacity, layer.blend);
      return;
    }
    const bool direct = !isolated && layer.frameOverlay();
    const auto textureAt = [&](float u, float v) {
      const auto uv = mapping.map(u, v);
      if (clip && !uv.inside()) return Color{};
      // A frame overlay retains the sampler's four fractional bits until the blend.
      if (direct) return rgba8::sampleBytesXY(*size, data, uv.u * size->width, uv.v * size->height);
      return samplePlate(*size, data, uv, mapping.split);
    };
    const auto unmult = [&](Color pixel) {
      if (layer.unmultUpper > 0) {
        const float peak = std::max({pixel[0], pixel[1], pixel[2]});
        pixel[3] = std::nearbyint(std::min(255.f, peak / layer.unmultUpper));
      }
      return pixel;
    };
    // Some transforms sample an already cropped, rounded RGBA8 layer.
    const bool sharpen = filter.kind == LayerFilter::Kind::Sharpen;
    const bool resample = layer.postScale != 1 || sharpen;
    if (resample) {
      plate_.resize(out.size());
      parallelPass(image_, plate_, [&](float x, float y, std::size_t) {
        const auto pixel = textureAt(x / image_.width, y / image_.height);
        // Sharpen changes RGB but retains the alpha computed from the original plate.
        return sharpen ? unmult(pixel) : pixel;
      });
    }
    if (sharpen) {
      scratch_.resize(out.size());
      sharpenMatte(image_, plate_, scratch_, filter.radius, filter.strength, filter.quality);
    }
    parallelPass(image_, out, [&](float x, float y, std::size_t offset) {
      Color front{};
      float weight = opacity;
      if (!paint && filter.kind != LayerFilter::Kind::Circle) front = readColor(source, offset);
      if (filter.kind == LayerFilter::Kind::Wipe) {
        const float t = filter.coverage(x / image_.width, y / image_.height, amount);
        for (auto& c : front) c = std::nearbyint(c * t);
      }
      if (filter.spin != 0) {
        const auto uv = spin.inverse(image_, x, y);
        front = uv.inside() ? samplePlate(image_, plate_, uv) : Color{};
      } else if (filter.kind == LayerFilter::Kind::Circle) {
        front = circle(x, y, offset);
      }
      if (gain != 1) {
        for (unsigned c = 0; c < 3; ++c) front[c] = std::min(255.f, std::nearbyint(front[c] * gain));
      }
      if (!data.empty()) {
        const float u = x / image_.width, v = y / image_.height;
        auto pixel = resample
            ? samplePlate(image_, plate_, {.5f + (u - .5f) / layer.postScale,
                                           .5f + (v - .5f) / layer.postScale})
            : textureAt(u, v);
        if (paint) {
          front = sharpen ? pixel : unmult(pixel);
          if (mapping.saturation != 0) {
            const float grey = front[0] * .20854f + front[1] * .702086f + front[2] * .089374f;
            for (int c = 0; c < 3; ++c)
              front[c] = std::nearbyint(std::clamp(
                  front[c] + mapping.saturation * (front[c] - grey), 0.f, 255.f));
          }
        } else {
          if (sharpen && filter.count) {
            // Black and white fades are stored in RGB before the luma key.
            for (int c = 0; c < 3; ++c) {
              pixel[c] = std::nearbyint(amount <= .5f ? pixel[c] * (2 * amount)
                                                       : std::lerp(pixel[c], 255.f, 2 * amount - 1));
            }
          }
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
  Composition(std::size_t width, std::size_t height, std::string_view id, double step = 0)
      : image_(width, height), step_(step), archive_(id) {
    int layers, textures;
    archive_.record(duration_, trim_, group_.base, layers, textures);
    checkMedia(duration_ > 0 && duration_ <= 60 && trim_ >= 0 && trim_ < duration_ &&
               textures >= 0 && textures <= (group_.base == "graph" ? static_cast<int>(TextureUsage{}.size()) : 10));
    const CompositionClock clock{archive_.preset(), archive_.version(), group_.base,
                                 duration_, layers, textures};
    trim_ = clock.endTrim(trim_);
    const float aspect = float(width) / height;
    TextureUsage used{};
    if (group_.base == "graph") {
      graph_.emplace().read(archive_, layers, textures, aspect, used);
    } else {
      checkMedia(textures > 0 && (group_.base == "A" || group_.base == "B" || group_.base == "clear"));
      group_.read(archive_, layers, textures, aspect, used);
      checkMedia(!group_.layers.empty());
      restoreTextureCut();
    }
    checkMedia(std::count(used.begin(), used.end(), true) <= (graph_ ? 6 : 4));
    std::size_t pixels = 0;
    for (int i = 0; i < textures; ++i) {
      textures_.push_back(archive_.readTexture());
      const auto& size = textures_.back().size;
      if (used[i]) pixels += size.width * size.height;
    }
    // Graphs can split a plate across additional masks within the same decoded budget.
    checkMedia(pixels <= 4u * 4096 * 4096);
    if (graph_) graph_->readExtensions(archive_);
    archive_.finishIndex();
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (copyEndpoint(image_, a, b, out, progress)) return;
    const Pixels originalA = a, originalB = b;
    inputs_.prepare(a, b);
    const auto at = [&](double p) { return std::round(p * 1e6) / 1e6 * (duration_ - trim_); };
    const double time = at(progress);
#ifdef QCUT_METAL_SLIDE_CHAIN
    const auto plate = [&](const MediaLayer& layer, double local) {
      return SlideChain::Plate{textures_[layer.texture].size, fetch(layer, local)};
    };
    if (graph_ && graph_->renderSlide(image_, a, b, out, time, plate)) return;
#endif
    const auto compose = [&](const MediaGroup& group, Pixels left, Pixels right, Output target, double t) {
      group.initialize(left, right, target);
      for (const auto& layer : group.layers) draw(layer, left, right, target, t, group);
    };
    const double previous = at(std::max(0., progress - step_));
    const auto field = [&](const MediaLayer& layer, double t, const Sampler& size, Output dst) {
      const auto source = fetch(layer, t);
      const auto& texture = textures_[layer.texture].size;
      parallelPass(size, dst, [&](float x, float y, std::size_t) {
        auto pixel = samplePlate(texture, source, {x / size.width, y / size.height});
        pixel[0] = std::floor(std::nearbyint(pixel[0] * 16) / 16 + .5f);
        return pixel;
      });
    };
    if (graph_) graph_->render(image_, a, b, out, time, compose, field, originalA, originalB, previous);
    else compose(group_, a, b, out, time);
  }
};

}  // namespace qcut::transitions::ae
