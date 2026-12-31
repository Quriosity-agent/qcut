#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "sequence-film-motion.hpp"
#include <optional>

namespace qcut::transitions {

class SequenceFilms {
  using Texture = ae::MediaArchive::Texture;
  enum class Mode { None, Up, Side, Center, Burst, Fog, Camera, Snow };
  Mode mode_{};
  bool firstLens_ = true;
  SequenceFilmMotion motion_;
  std::optional<Texture> mask_, lut_;
  struct Layout {
    Mode mode;
    int count, masks = 0;
  };
  static Layout layout(std::string_view id) {
    if (id == "fire-up") return {Mode::Up, 63, 63};
    if (id == "fire-side") return {Mode::Side, 58, 57};
    if (id == "fire-center") return {Mode::Center, 62, 62};
    if (id == "burst") return {Mode::Burst, 50};
    if (id == "fog") return {Mode::Fog, 120};
    if (id == "camera-lens") return {Mode::Camera, 55};
    if (id == "snow-slide") return {Mode::Snow, 40};
    return {};
  }

  static Color composite(Color back, Color effect) {
    auto result = ae::quantize(effect);
    result = mixColor(back, result, result[3] / 255);
    result[3] = 255;
    return result;
  }

 public:
  static Color tint(const Sampler& cube, Pixels data, Color c, float blend, bool rgba8 = false) {
    const float blue = c[2] * (63.f / 255);
    const auto slice = [&](int level) {
      const auto offset = [](int tile, float value) {
        return tile * 64 + .5f + std::nearbyint(value * (63.f * 256 / 255)) / 256;
      };
      const auto color = cube.sampleXY(data, offset(level % 8, c[0]), offset(level / 8, c[1]));
      // RGBA8 lookup textures round each slice before interpolation along blue.
      return rgba8 ? sequence::texel(color) : color;
    };
    const auto color = mixColor(slice(int(blue)), slice(int(std::ceil(blue))), blue - int(blue));
    return mixColor(c, color, blend);
  }

 private:
  void burn(const Sampler& image, ae::MediaArchive& archive, Texture& plate, Pixels a, Pixels b,
            Output out, double progress) {
    // Fire plates skip the lead-in and hold before the trailing color-only frame.
    const int count = int(plate.frames.size()) - 1;
    const int index = std::min(int(progress * count) + 1, count - 1);
    const auto mask = archive.fetch(*mask_, index);
    const auto color = archive.fetch(plate, index);
    const auto lookup = archive.fetch(*lut_, 0);
    const auto& size = plate.size;
    const float w = image.width, h = image.height;
    const bool rotate = mode_ == Mode::Center && w > h;
    const float scale = mode_ == Mode::Up ? size.height / h : size.width / (rotate ? h : w);
    const float strength = .7f * std::min(1., 3 * std::sin(progress * 3.1415926));
    ae::parallelPass(image, out, [&](float x, float y, std::size_t k) {
      auto tx = sequencePixel(rotate ? h - y : x, rotate ? h : w, size.width, scale);
      auto ty = sequencePixel(rotate ? x : y, rotate ? w : h, size.height, scale);
      if (mode_ == Mode::Center && !rotate) {
        tx = size.width - tx;
        ty = size.height - ty;
      }
      const auto base = readColor(b, k);
      if (tx < 0 || tx > size.width || ty < 0 || ty > size.height) return base;
      const float amount = sequence::filtered(size.sampleXY(mask, tx, ty)[3]);
      const auto grade = [&](Color c) { return tint(lut_->size, lookup, c, strength, true); };
      auto result = mixColor(grade(base), grade(readColor(a, k)), amount);
      const auto fg = sequence::texel(size.sampleXY(color, tx, ty));
      for (int j = 0; j < 3; ++j) {
        const float light = (fg[j] / 255) * (fg[3] / 255);
        result[j] = sequence::toByte(1 - (1 - result[j] / 255) * (1 - light));
      }
      result[3] = 255;
      return result;
    });
  }

 public:
  static bool supports(std::string_view id) { return layout(id).mode != Mode::None; }
  bool active() const { return mode_ != Mode::None; }
  void load(ae::MediaArchive& archive, std::string_view id, const Texture& plate) {
    const auto spec = layout(id);
    mode_ = spec.mode;
    if (!active()) return;
    ae::checkMedia(int(plate.frames.size()) == spec.count);
    if (spec.masks) {
      mask_.emplace(archive.readTexture());
      lut_.emplace(archive.readTexture());
      ae::checkMedia(int(mask_->frames.size()) == spec.masks &&
                     mask_->size.width == plate.size.width &&
                     mask_->size.height == plate.size.height && lut_->frames.size() == 1 &&
                     lut_->size.width == 512 && lut_->size.height == 512);
    }
  }

  void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate, Pixels a, Pixels b,
              Output out, double progress) {
    if (mask_) return burn(image, archive, plate, a, b, out, progress);
    const auto index = std::min(int(progress * plate.frames.size()), int(plate.frames.size()) - 1);
    const auto data = archive.fetch(plate, index);
    const auto& size = plate.size;
    const float w = image.width, h = image.height;
    const float cover = std::min(size.width / w, size.height / h);
    float sx = cover, sy = cover;
    SequenceFilmMotion::Lens lens{a, 0};
    Pixels backing = a;
    if (mode_ == Mode::Fog) {
      sx = size.width / w;
      sy = size.height / h;
      backing = motion_.fog(image, a, progress);
    } else if (mode_ == Mode::Camera) {
      lens = motion_.lens(image, a, b, progress);
      backing = lens.data;
    } else if (mode_ == Mode::Snow) {
      backing = motion_.slide(image, a, b, progress);
      sx = size.width / std::max(w, h * 16 / 9);
      sy = size.height / std::max(h, w * 9 / 16);
    }
    const auto source = progress >= .45 ? b : a;
    ae::parallelPass(image, out, [&](float x, float y, std::size_t k) {
      const auto tx = sequencePixel(x, w, size.width, sx);
      const auto ty = sequencePixel(y, h, size.height, sy);
      auto fg = size.sampleXY(data, tx, ty);
      const auto base = readColor(backing, k);
      if (mode_ == Mode::Fog || mode_ == Mode::Snow) {
        fg = sequence::texel(fg);
        const auto effect = mode_ == Mode::Fog ? mixColor(base, readColor(b, k), fg[0] / 255)
                                               : ae::normal(base, fg);
        return composite(base, sequence::toBytes(effect));
      }
      if (mode_ == Mode::Camera) {
        auto result = lens.sample(image, x, y);
        // The lens's startup draw still uses the plate's premultiplied color.
        if (firstLens_) {
          result = mixColor(base, fg, fg[3] * fg[3] / (255 * 255));
          result[3] = 255;
          return result;
        }
        for (int j = 0; j < 3; ++j)
          result[j] = result[j] * (1 - fg[3] / 255) + std::min(fg[j], fg[3]);
        result[3] += (fg[3] - result[3]) * fg[3] / 255;
        return composite(base, result);
      }
      for (int j = 0; j < 3; ++j) fg[j] *= fg[3] / 255;
      return composite(base, ae::normal(readColor(source, k), fg));
    });
    firstLens_ = false;
  }
};

}  // namespace qcut::transitions
