#pragma once

#include "ae-animated-value.hpp"
#include "ae-fxaa.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

class VatPanels {
  struct Panel {
    bool second;
    float left, bottom, z, right, top;
  };
  static constexpr int frameCount = 180;
  static constexpr float tangent = .49967168f;
  std::vector<Panel> panels_;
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
      float x, y, dx, dy, depth;
      float left, top, right, bottom;
    };
    std::array<Rect, 6> rects{};
    // The frame clock includes the final key, while the atlas has 180 rows.
    const double progress = std::clamp(time / 2, 0., 1.);
    const int row = std::min(frameCount-1, int(std::round(progress * frameCount*frameCount / (frameCount+1))));
    for (int j = 0; j < count_; ++j) {
      const auto& p = panels_[row*count_ + j];
      const float scale = .5f / (tangent * (2-p.z));
      const float x = (.5f + scale*p.left)*image.width, y = (.5f - scale*p.top)*image.height;
      const float w = image.width*scale*(p.right-p.left), h = image.height*scale*(p.top-p.bottom);
      const auto snap = [](float v) { return std::nearbyint(v * 256) / 256; };
      rects[j] = {p.second ? b : a, x, y, 1/w, 1/h, p.z, snap(x), snap(y), snap(x+w), snap(y+h)};
    }
    // Front-facing mesh triangles are submitted before the reverse faces.
    std::stable_partition(rects.begin(), rects.begin()+count_,
                          [&](const Rect& p) { return p.source.data() == a.data(); });
    const float strength = blend_.at(time);
    scratch.resize(out.size());
    parallelPass(image, scratch, [&](float x, float y, std::size_t) {
      float depth = -33;
      Color result{};
      for (int j = 0; j < count_; ++j) {
        const auto& p = rects[j];
        if (p.depth <= depth || x < p.left || y <= p.top || x >= p.right || y > p.bottom) continue;
        depth = p.depth;
        const auto source = rgba8::sampleBytesXY(image, p.source, (x-p.x)*p.dx * image.width,
                                                 (y-p.y)*p.dy * image.height);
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
