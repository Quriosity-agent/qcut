#pragma once

#include "ae-animated-value.hpp"
#include "ae-fxaa.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

struct VatPanel {
  bool second;
  float left, bottom, z, right, top;
};

#ifdef QCUT_METAL_FXAA
bool metalVatPanels(const Sampler& image, Pixels a, Pixels b, Output out,
                    std::span<const VatPanel> panels, float strength);
#endif

class VatPanels {
  static constexpr int frameCount = 180;
  static constexpr float tangent = .49967168f;
  std::vector<VatPanel> panels_;
  int count_;
  AnimatedValue blend_;

  static float fifth(float x) { return x*x*x*x*x; }

  // Burley diffuse and GGX specular for a frontal light on parallel panels.
  static Color shade(Color rgb, float x, float y, float blend) {
    const float v = 1 / std::sqrt(1 + tangent*tangent * (x*x + y*y));
    const float h2 = .5f * (1 + v);
    const float edge = fifth(1 - v);
    const float fresnel = fifth(1 - std::sqrt(h2));
    constexpr float pi = 3.14159265f;
    const float diffuse = .75f / pi * (1 + (.5f + h2) * edge);
    const float denom = 1 - .9375f * h2;
    const float distribution = .0625f / (pi * denom * denom);
    const float smith = .5f / (std::sqrt(.9375f*v*v + .0625f) + v);
    const float specular = distribution * smith / (4*v + .001f);
    // The dielectric term clamps reflectance to .02 even with the authored zero.
    constexpr float dielectric = .16f * .02f * .02f;
    for (int c = 0; c < 3; ++c) {
      const float base = rgb[c] / 255;
      const float f0 = base * .25f + .75f * dielectric;
      const float f = f0 + (1-f0) * fresnel;
      const float energy = 1 + .5f*f0*(1-f0)*(1-.75f*edge)/(1-(1-f0)*(1-f0)*20/21);
      const float lit = 3 * 255 * (base * diffuse + f * specular * energy);
      rgb[c] = std::lerp(rgb[c], lit, blend);
    }
    return rgb;
  }

 public:
  void read(MediaArchive& archive) {
    blend_.read(archive, 0, 1);
    int frames;
    archive.record(frames, count_);
    checkMedia(frames == frameCount && (count_ == 4 || count_ == 6));
    panels_.resize(frames * count_);
    for (auto& p : panels_) {
      archive.record(p.second, p.left, p.bottom, p.z, p.right, p.top);
      checkMedia(p.left >= -32 && p.right <= 32 && p.bottom >= -32 && p.top <= 32 &&
                 p.z >= -32 && p.z <= 1.5f && p.right-p.left >= .01f && p.top-p.bottom >= .01f);
    }
  }

  void draw(const Sampler& image, Pixels a, Pixels b, Output out, double time,
            std::vector<std::uint8_t>& scratch) const {
    struct Rect {
      Pixels source;
      float dx, dy, depth;
      float left, top, right, bottom;
    };
    std::array<Rect, 6> rects{};
    // The frame clock includes the final key, while the atlas has 180 rows.
    const double progress = std::clamp(time / 2, 0., 1.);
    const int row = std::min(frameCount-1, int(std::round(progress * frameCount*frameCount / (frameCount+1))));
    const float strength = blend_.at(time);
    scratch.resize(out.size());
    const std::span<const VatPanel> panels(panels_.data() + row * count_, count_);
#ifdef QCUT_METAL_FXAA
    if (metalVatPanels(image, a, b, scratch, panels, strength)) {
      fxaa(image, scratch, out);
      return;
    }
#endif
    for (int j = 0; j < count_; ++j) {
      const auto& p = panels[j];
      const float scale = .5f / (tangent * (2-p.z));
      // Coverage and interpolated UVs share the same 8-bit subpixel grid.
      const auto project = [&](float v, float extent) {
        return std::nearbyint((.5f + scale*v)*extent*256) / 256;
      };
      const float left = project(p.left, image.width), right = project(p.right, image.width);
      const float top = project(-p.top, image.height), bottom = project(-p.bottom, image.height);
      rects[j] = {p.second ? b : a, right > left ? 1/(right-left) : 0,
                  bottom > top ? 1/(bottom-top) : 0, p.z, left, top, right, bottom};
    }
    // Front-facing mesh triangles are submitted before the reverse faces.
    std::stable_partition(rects.begin(), rects.begin()+count_,
                          [&](const Rect& p) { return p.source.data() == a.data(); });
    parallelPass(image, scratch, [&](float x, float y, std::size_t) {
      float depth = -33;
      Color result{};
      for (int j = 0; j < count_; ++j) {
        const auto& p = rects[j];
        if (p.depth <= depth || x < p.left || y <= p.top || x >= p.right || y > p.bottom) continue;
        depth = p.depth;
        // Y runs downward. The included bottom edge lands at v=1 and repeats row zero.
        const float u = (x-p.left)*p.dx;
        const float v = y == p.bottom ? 0.f : (y-p.top)*p.dy;
        const auto source = rgba8::sampleBytesXY(image, p.source, u*image.width, v*image.height);
        const auto lit = shade(source, (2*x-image.width)/image.height, 2*y/image.height-1, strength);
        result = mixColor(result, lit, lit[3] / 255);
      }
      for (auto& value : result) value = rgba8::toByte(value / 255);
      return result;
    });
    fxaa(image, scratch, out);
  }
};

}  // namespace qcut::transitions::ae
