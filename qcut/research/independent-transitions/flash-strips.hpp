#pragma once

#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions {

class FlashStrips {
  using Centers = std::array<float, 5>;

  // Keyframes ease along the Bezier curve (1/3, 0, 2/3, 1). The native values are those of a solver
  // that takes ten bisection steps and returns the middle of the last interval.
  static float ease(float low, float high, float time) {
    if (time <= low) return 0;
    if (time >= high) return 1;
    const float t = (std::floor((time - low) / (high - low) * 1024) + .5f) / 1024;
    return t * t * (3 - 2 * t);
  }

  struct Pulse {
    float start, white, reveal, peak, dip, settle;

    float exposure(float time) const { return ease(start, white, time); }

    // The reveal is mixed with a whole byte of opacity, as an RGBA8 matte stores it.
    float opacity(float time) const {
      float value = ease(reveal, peak, time);
      if (time > peak) value = std::fma(-.66f, ease(peak, dip, time), 1.f);
      if (time >= dip) value = std::fma(.66f, ease(dip, settle, time), .34f);
      return rgba8::toByte(value) / 255;
    }
  };
  static constexpr Pulse pulses[] = {
      {0, .105078, .07332, .171133, .268867, .36668},
      {.73332, .838437, .77, .875078, .95043, 1.06332},
      {1.39332, 1.498438, 1.46668, 1.571758, 1.647109, 1.76},
      {.36668, .471758, .40332, .508437, .58375, .69668},
      {1.1, 1.205078, 1.13668, 1.241758, 1.317109, 1.43},
  };

  static Centers centers(float aspect) {
    if (aspect < .59375f) return {.10115132, .30049342, .49967105, .69901316, .89868421};
    if (aspect < .6875f) return {.10197370, .30077129, .50017009, .69936849, .89896769};
    if (aspect < .875f) return {.10121593, .30022827, .49961099, .69948753, .89911716};
    if (aspect < 1.16667f) return {.11740741, .31925926, .51740741, .71796296, .91592593};
    if (aspect < 1.55556f) return {.10066806, .29976528, .49900139, .69816806, .89851528};
    if (aspect < 1.81389f) return {.10087995, .29983829, .50020287, .69952579, .89858829};
    if (aspect < 1.925f) return {.10085901, .30075484, .50106734, .70101526, .89997359};
    if (aspect < 2.175f) return {.10014839, .29853380, .49858589, .69853380, .89962755};
    return {.10085901, .30091109, .50070276, .70039026, .90033818};
  }

  Sampler image_;
  AEInputs inputs_;

  // First column right of a strip edge. Strips are quads: the rasterizer snaps an edge to the nearest
  // 1/256 pixel, ties to the right, and a pixel center on the edge belongs to the quad on its right.
  std::size_t column(double edge) const {
    const double snapped = std::floor(edge * image_.width * 256 + .5) / 256;
    return std::clamp(std::ceil(snapped - .5), 0., double(image_.width));
  }

 public:
  FlashStrips(std::size_t width, std::size_t height) : image_(width, height) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const float time = progress * 1.96;
    const float aspect = float(image_.width) / image_.height;
    const bool square = aspect >= .875f && aspect < 1.16667f;
    const Centers white = centers(aspect);
    const Centers reveal = square ? Centers{.11666667, .31731481, .5175, .71712963, .91592593} : white;
    const double pivot = square ? .58465608 : .5;
    const double width = .19 + .06 * std::max(0., progress * 1.96 - 1.76);
    // The next strip's white base covers the previous reveal at overlapping edges.
    std::vector<std::array<float, 2>> gain(image_.width);
    const auto strip = [&](double center, double extent) {
      const double left = center - pivot * extent;
      const auto begin = column(left), end = column(left + extent);
      return std::span(gain).subspan(begin, end - begin);
    };
    for (unsigned i = 0; i < white.size(); ++i) {
      const auto pulse = pulses[i];
      const float exposure = pulse.exposure(time), opacity = pulse.opacity(time);
      for (auto& [flash, mask] : strip(white[i], .202)) {
        flash = exposure + (1 - exposure) * flash;
        mask *= 1 - exposure;
      }
      for (auto& [flash, mask] : strip(reveal[i], width)) mask = std::max(mask, opacity);
    }
    ae::parallelPass(image_, out, [&](float x, float, std::size_t offset) {
      const auto [flash, mask] = gain[std::size_t(x)];
      auto base = ae::quantize(ae::normal(readColor(a, offset), {255, 255, 255, 255}, flash));
      return ae::normal(base, readColor(b, offset), mask);
    });
  }
};

}  // namespace qcut::transitions
