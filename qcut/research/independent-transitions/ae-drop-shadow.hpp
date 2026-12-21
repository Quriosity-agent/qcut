#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

struct DropShadow {
  float radius, angle, distance, opacity;

  void read(MediaArchive& archive) {
    archive.record(radius, angle, distance, opacity);
    checkMedia(radius >= 0 && radius <= 128 && std::abs(angle) <= 360 &&
               distance >= 0 && distance <= 1080 && opacity >= 0 && opacity <= 1);
  }

  // Combine the virtual 1080-line taps that fall on the same two source pixels.
  static std::vector<float> kernel(float extent, float unit) {
    std::vector<float> weights(2 + int(extent * unit));
    weights[0] = 1;
    float sum = 1;
    for (int i = 1; i <= extent; ++i) {
      const float t = i / extent, weight = std::exp(-3.125f * t * t);
      const float offset = i * unit;
      const int left = int(offset);
      const float fraction = offset - left;
      weights[left] += (left == 0 ? 2 : 1) * (1 - fraction) * weight;
      weights[left + 1] += fraction * weight;
      sum += 2 * weight;
    }
    for (float& w : weights) w /= sum;
    return weights;
  }

  void draw(const Sampler& image, Pixels src, Output out, std::vector<std::uint8_t>& mask,
            std::vector<std::uint8_t>& temp) const {
    const float w = image.width, h = image.height;
    const float unit = std::min(w, h) / 1080;
    const float scale = w / (w + 2 * radius * unit);
    mask.resize(src.size());
    temp.resize(src.size());
    parallelPass(image, mask, [&](float x, float y, std::size_t) {
      const UV uv{.5f + (x / w - .5f) / scale, .5f + (y / h - .5f) / scale};
      return uv.inside() ? texture(image, src, uv) : Color{};
    });
    const auto taps = kernel(radius * scale, unit);
    const auto convolve = [&](Pixels in, Output dst, bool vertical) {
      const auto stride = vertical ? image.width * 4 : 4;
      const auto bound = vertical ? image.height : image.width;
      parallelPass(image, dst, [&](float x, float y, std::size_t pos) {
        const auto u = std::size_t(vertical ? y : x);
        pos += 3;
        float a = in[pos] * taps[0];
        for (std::size_t i = 1; i < taps.size(); ++i) {
          if (i <= u) a += in[pos - i * stride] * taps[i];
          if (i + u < bound) a += in[pos + i * stride] * taps[i];
        }
        return Color{0, 0, 0, a};
      });
    };
    convolve(mask, temp, false);
    convolve(temp, mask, true);
    // The light offset uses the normalized screen width for both axes.
    const float delta = distance * unit * unit / w;
    const float dx = delta * std::cos(angle * radians);
    const float dy = delta * std::sin(angle * radians);
    parallelPass(image, out, [&](float x, float y, std::size_t pos) {
      const auto color = readColor(src, pos);
      if (color[3] == 255) return color;
      const UV uv{.5f + (x / w - .5f + dx) * scale, .5f + (y / h - .5f - dy) * scale};
      const float alpha = uv.inside() ? texture(image, mask, uv)[3] * opacity : 0;
      return normal({0, 0, 0, alpha}, color);
    });
  }
};

}  // namespace qcut::transitions::ae
