#pragma once

#include "ae-archive.hpp"
#include "ae-keyframes.hpp"
#include "ae-transform.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions {

template<class T>
inline T sequencePosition(T center, T extent, T length, T scale) {
  return ((center - extent / 2) * scale + length / 2) * 256;
}

inline float sequencePixel(float center, float extent, float length, float scale) {
  return std::nearbyint(sequencePosition(center, extent, length, scale)) / 256;
}

namespace sequence {

// Round once at 1/256 texel precision. Float arithmetic can create false ties on cropped plates.
inline float platePixel(double center, double extent, double length, double scale) {
  return std::round(sequencePosition(center, extent, length, scale)) / 256;
}

using rgba8::filtered;
using rgba8::mix;
using rgba8::texel;
using rgba8::toByte;

// Sprite UVs round half-texels up. AE layer transforms round ties to even.
inline Color sampleXY(const Sampler& image, Pixels data, float x, float y) {
  const auto align = [](float value) { return std::floor(value * 256 + .5f) / 256; };
  return texel(image.sampleXY(data, align(x), align(y)));
}

inline Color sample(const Sampler& image, Pixels data, float u, float v) {
  return sampleXY(image, data, u * image.width, v * image.height);
}

inline Color sample(const Sampler& image, Pixels data, ae::UV uv) {
  return sample(image, data, uv.u, uv.v);
}

inline Color toBytes(Color color) {
  for (auto& channel : color) channel = toByte(channel / 255);
  return color;
}

}  // namespace sequence

class SequencePipeline {
  using Archive = ae::MediaArchive;
  using Texture = Archive::Texture;
  std::vector<std::uint8_t> held_;

  struct Layer {
    const Sampler& tex;
    Pixels pixels;
    float sx, sy;

    Layer(Archive& archive, Texture& t, int frame, float w, float h)
        : tex(t.size), pixels(archive.fetch(t, frame)), sx(tex.width / w), sy(tex.height / h) {}

    Color operator()(float x, float y) const {
      return sequence::texel(tex.sampleXY(pixels, sequencePixel(x, 0, tex.width, sx),
                                         sequencePixel(y, 0, tex.height, sy)));
    }
  };

  static Color zoom(const Sampler& image, Pixels pixels, float x, float y, float invScale) {
    return sequence::texel(image.sampleXY(pixels, sequencePixel(x, 0, image.width, invScale),
                                         sequencePixel(y, 0, image.height, invScale)));
  }

  static Color addLight(Color rgb, Color light) {
    const float alpha = rgb[3] / 255;
    const float gain = alpha / (alpha + .0001f);
    for (int k = 0; k < 3; ++k) {
      const float value = std::fma(rgb[k] / 255, gain, light[k] / 255 * alpha);
      rgb[k] = sequence::toByte(std::min(alpha, value));
    }
    rgb[3] = sequence::toByte(alpha);
    return rgb;
  }

  struct DoodleLayout {
    float artwork;
    std::array<float, 4> scales;

    static DoodleLayout select(float aspect) {
      if (aspect >= 7.f / 8 && aspect < 7.f / 6) return {1900.f / 1280, {.64f, .782f, .92f, 1}};
      if (aspect < 21.f / 32 || aspect >= 14.f / 9)
        return {.873f * 2003 / 1280, {.76296f, .97971f, 1, 1}};
      return {2003.f / 1440, {.6f, .74f, .87f, 1}};
    }
  };

 public:
  static void flow(const Sampler& s, Archive& archive, Texture& plate, std::span<Texture> layers,
                   Pixels a, Pixels b, Output out, double p) {
    const float side = std::max(s.width, s.height);
    const int i = int(p * 37);
    const Layer mask(archive, plate, i, side, side);
    const Layer light(archive, layers[0], i, side, side);
    // Rounding curve controls to exact thirds shifts the 75% inverse by a clock tick.
    const float sa = 1 / (1 + .2 * ae::Easing{.166666667, 0, .833333333, 1}.sample(p));
    const float sb =
        1 / (1 + 1.05481481481 * (1 - ae::Easing{.33333333, 0, .66666667, 1}.sample(p)));
    ae::parallelPass(s, out, [&](float x, float y, std::size_t) {
      x -= s.width * .5f;
      y -= s.height * .5f;
      const float u = s.width > s.height ? -y : x, v = s.width > s.height ? x : y;
      const auto color = mixColor(zoom(s, b, x, y, sb), zoom(s, a, x, y, sa), mask(u, v)[0] / 255);
      return addLight(color, light(u, v));
    });
  }

  static void doodle(const Sampler& s, Archive& archive, Texture& plate, std::span<Texture> layers,
                     Pixels a, Pixels b, Output out, double p) {
    const float aspect = float(s.width) / s.height;
    const bool rotate = aspect >= 7.f / 6;
    const bool square = !rotate && aspect >= 7.f / 8;
    const auto layout = DoodleLayout::select(aspect);
    const float w = rotate ? s.height : s.width, h = rotate ? s.width : s.height;
    const float ratio = square ? 1 : .75f;
    const float span = std::max(w, h * ratio) * layout.artwork;
    const int i = std::min(49, int(50 * p));
    const Layer mask(archive, square ? plate : layers[1], i, span, span / ratio);
    const Layer line(archive, layers[square ? 0 : 2], i, span, span / ratio);
    constexpr std::array<int, 3> steps = {37, 41, 45};
    const float invScale =
        1 / layout.scales[std::upper_bound(steps.begin(), steps.end(), i) - steps.begin()];
    ae::parallelPass(s, out, [&](float x, float y, std::size_t offset) {
      x -= s.width * .5f;
      y -= s.height * .5f;
      const float u = rotate ? -y : x, v = rotate ? x : y;
      const auto ink = line(u, v);
      const float opacity = mask(u, v)[3] / 255;
      const auto bg = readColor(a, offset);
      const auto fg = zoom(s, b, x, y, invScale);
      Color color;
      for (unsigned k = 0; k < 4; ++k) {
        const float base =
            std::fma(fg[k] / 255, opacity, bg[k] / 255 * (1 - opacity * fg[3] / 255));
        color[k] = sequence::toByte(std::fma(1 - ink[3] / 255, base, ink[k] / 255));
      }
      return color;
    });
  }

  void pull(const Sampler& s, Archive& archive, Texture& plate, std::span<Texture> layers, Pixels a,
            Pixels b, Output out, double p) {
    // The 23-frame strip starts three thousandths of a frame past the first exposure.
    const double t = p * 23 + .003;
    constexpr std::array<int, 5> steps = {3, 10, 13, 18, 20};
    const auto i = std::upper_bound(steps.begin(), steps.end(), t) - steps.begin();
    // A short cut can skip the capture interval, leaving the outgoing plane transparent.
    if (i == 0) held_.assign(a.begin(), a.end());
    const bool tall = s.width < s.height;
    const float w = tall ? s.height : s.width, h = tall ? s.width : s.height;
    const Layer first(archive, plate, i, w, h), second(archive, layers[0], i, w, h),
        paper(archive, layers[1], i, w, h);
    constexpr std::array<float, 6> from = {640, 756, 1084, 1324, 1601, 1862};
    constexpr std::array<float, 6> to = {640, -517, -50, 160, 355, 621};
    const float moveA = (640 - from[i]) * w / 1280, moveB = (640 - to[i]) * w / 1280;
    const float gain = 153 * std::max(0., 1 - std::abs(t - 2) / 2);
    ae::parallelPass(s, out, [&](float x, float y, std::size_t) {
      auto sample = [&](Pixels src, float offset) {
        const float u = x + (tall ? 0 : offset), v = y + (tall ? offset : 0);
        if (src.empty() || u <= 0 || v < 0 || u > s.width || v > s.height) return Color{};
        return sequence::sampleXY(s, src, u, v);
      };
      const float u = (tall ? y : x) - .5f * w, v = (tall ? s.width - x : y) - .5f * h;
      const auto ink = paper(u, v);
      const auto left = sample(held_, moveA), right = sample(b, moveB);
      const float la = first(u, v)[3] / 255, ra = second(u, v)[3] / 255;
      Color color;
      for (unsigned k = 0; k < 4; ++k)
        color[k] = ink[k] + (1 - ink[3] / 255) * (la * left[k] + ra * right[k]);
      return addLight(color, {gain, gain, gain, 0});
    });
  }
};

}  // namespace qcut::transitions
