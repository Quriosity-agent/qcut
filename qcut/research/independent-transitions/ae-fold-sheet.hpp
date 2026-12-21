#pragma once

#include "ae-gaussian.hpp"
#include "ae-spatial-path.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

class FoldSheet {
  std::optional<Track<2>> path_;
  AnimatedValue angle_, radius_, blur_, quality_;
  float left_, right_;
  bool useAlpha_;
  std::string side_, material_;
  Color pigment_{};

 public:
  void read(MediaArchive& archive) {
    archive.record(left_, right_, useAlpha_, side_, material_, pigment_[0], pigment_[1], pigment_[2]);
    checkMedia(0 <= left_ && left_ < right_ && right_ <= 1);
    checkMedia(side_ == "both" || side_ == "front" || side_ == "back");
    checkMedia(material_ == "texture" || material_ == "solid" || material_ == "shadow");
    for (float c : pigment_) checkMedia(c >= 0 && c <= 255);
    pigment_[3] = 255;
    path_ = readSpatialPath(archive, 1);
    angle_.read(archive, -36000, 36000);
    radius_.read(archive, 0, 1);
    blur_.read(archive, 0, 200);
    quality_.read(archive, 0, 1);
  }

  void draw(const Sampler& image, Pixels back, Pixels front, Output out, double time,
            std::vector<std::uint8_t>& crop, std::vector<std::uint8_t>& scratch) const {
    const auto hinge = path_->at(time).value();
    const float angle = angle_.at(time) * radians;
    const float nx = std::sin(angle), ny = std::cos(angle);
    const float tangent = nx * hinge[0] + ny * hinge[1];
    const float radius = radius_.at(time), quarter = 1.5707963268f * radius;
    const bool shadow = material_ == "shadow", solid = material_ == "solid";
    const bool showFront = side_ != "back", showBack = side_ != "front";
    const float left = std::ceil(left_ * image.width - .5f), right = std::ceil(right_ * image.width - .5f);
    const auto sample = [&](UV uv, bool reverse) {
      if (!uv.inside()) return Color{};
      if (reverse && !shadow && !solid) return texture(image, front, uv);
      // Mask the original sheet before interpolation, including subpixel edge coverage.
      const float x = std::clamp(uv.u * image.width, .5f, image.width - .5f);
      const float coverage = std::clamp(.5f + std::min(x - left, right - x), 0.f, 1.f);
      if (!coverage || left == right) return Color{};
      Color pixel = pigment_;
      if (!reverse && !shadow) {
        pixel = image.sampleXY(back, std::clamp(x, left + .5f, right - .5f), uv.v * image.height);
        if (!useAlpha_) pixel[3] = 255;
      }
      for (auto& c : pixel) c *= coverage;
      return pixel;
    };
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float u = x / image.width, v = y / image.height;
      // The crease normal is defined in upward UV. Only the curved part needs unrolling.
      const float d = nx * u + ny * (1 - v) - tangent;
      if (d < -radius) return Color{};
      const float arc = d >= 0 ? d : radius * std::asin(d / radius);
      const float shift = arc - d, reflected = shift - 2 * (arc + quarter);
      Color a = showBack ? sample({u + nx * shift, v - ny * shift}, false) : Color{};
      // The curved back face is drawn over transparent using its own coverage.
      if (d < 0 && showBack) {
        const float alpha = a[3] / 255;
        for (auto& c : a) c *= alpha;
      }
      if (!showFront) return a;
      const auto b = sample({u + nx * reflected, v - ny * reflected}, true);
      return showBack ? mixColor(a, b, b[3] / 255) : b;
    });
    const float amount = blur_.at(time);
    if (amount > .01f) {
      GaussianBlur blur(image, amount);
      crop.resize(blur.size.width * blur.size.height * 4);
      scratch.resize(crop.size());
      blur.filter(image, out, out, crop, scratch, amount, 1, quality_.at(time), 0, false, true);
    }
  }
};

inline void bulgeSheet(const Sampler& image, Pixels src, Output out, float bend) {
  const float k = bend * (bend > 0 ? .009f : .0075f);
  parallelPass(image, out, [&](float x, float y, std::size_t) {
    const float u = x / image.width - .5f, v = y / image.height - .5f;
    float scale = 1;
    // Invert the sinusoidal displacement along each ray. UVs stop 0.0001 inside the plane.
    for (int i = 0; i < 10 && k != 0; ++i) {
      const float previous = scale;
      scale = 1 / (1 + k * std::cos(3.14159265f * u * scale) * std::cos(3.14159265f * v * scale));
      if (std::abs(previous - scale) < 1e-7f) break;
    }
    scale *= .9998f;
    return texture(image, src, {.5f + scale * u, .5f + scale * v});
  });
}

}  // namespace qcut::transitions::ae
