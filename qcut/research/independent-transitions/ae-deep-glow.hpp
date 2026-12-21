#pragma once

#include "ae-layers.hpp"
#include <memory>
#include <vector>

namespace qcut::transitions::ae {

class DeepGlow {
  struct Stage {
    float interval, samples, opacity;
  };

  static Stage stage(int index, float radius) {
    constexpr std::array<int, 7> support{1, 1, 2, 3, 5, 6, 7};
    const float scale = radius / 100;
    const float spacing = scale / (1.5f * std::max(1.f, .5f * (1 + scale)));
    return {spacing * index, std::min(scale * support[index - 1], index * 6.f),
            2.f * std::pow(.05f, .125f) / index};
  }

#ifdef QCUT_METAL_AE_GLOW
  struct Textures;
  std::shared_ptr<Textures> textures_;
  bool applyMetal(const Sampler& image, const Sampler& reduced, Pixels src, Output out, float exposure,
                  float threshold, float radius);
#endif

  struct Tap {
    int offset;
    float weight, fraction;
  };
  std::vector<std::uint8_t> light_, reduced_, work_;

  static float texel(float v) {
    return std::nearbyint(v * 16) / 16;
  }

  static void resample(const Sampler& target, Output dst, const Sampler& source, Pixels src) {
    const float sx = float(source.width) / target.width;
    const float sy = float(source.height) / target.height;
    parallelPass(target, dst, [&](float x, float y, std::size_t) {
      auto pixel = source.sampleXY(src, std::nearbyint(x * sx * 256) / 256,
                                   std::nearbyint(y * sy * 256) / 256);
      // Rounding on the half-step is biased towards the center of the UNORM range.
      for (auto& v : pixel) v = std::floor(v + (v < 128 ? 17.f : 15.f) / 32);
      return pixel;
    });
  }

  static void convolve(const Sampler& size, Pixels src, Output dst,
                       float interval, float count, bool vertical) {
    const int limit = int(vertical ? size.height : size.width) - 1;
    const int stride = vertical ? size.width * 4 : 4;
    std::array<Tap, 42> taps{};
    const int end = std::clamp(int(count), 1, int(taps.size()));
    float norm = 1;
    for (int k = 1; k < end; ++k) {
      const float sigma = 3.75f * k / count;
      const float weight = std::exp(-.5f * sigma * sigma);
      norm += 2 * weight;
      const float distance = std::nearbyint(interval * k * 256) / 256;
      taps[k] = {int(distance), weight, distance - int(distance)};
    }
    parallelPass(size, dst, [&](float x, float y, std::size_t index) {
      const int at = int(vertical ? y : x);
      auto color = readColor(src, index);
      for (int c = 0; c < 3; ++c) color[c] *= color[c];
      for (int k = 1; k < end; ++k) {
        const auto [offset, weight, t] = taps[k];
        for (int sign : {-1, 1}) {
          const int position = at + sign * offset;
          const auto a = std::ptrdiff_t(index) + (std::clamp(position, 0, limit) - at) * stride;
          const auto b = std::ptrdiff_t(index) + (std::clamp(position + sign, 0, limit) - at) * stride;
          for (int c = 0; c < 3; ++c) {
            const float v = texel(src[a + c] + (src[b + c] - src[a + c]) * t);
            color[c] += weight * v * v;
          }
        }
      }
      for (int c = 0; c < 3; ++c) color[c] = std::sqrt(color[c] / norm);
      color[3] = 255;
      return color;
    });
  }

  void spread(const Sampler& image, const Sampler& reduced, int passIndex, float exposure,
              float radius) {
    const auto [spacing, samples, opacity] = stage(passIndex, radius);
    resample(reduced, reduced_, image, light_);
    convolve(reduced, reduced_, work_, spacing * reduced.width / image.width, samples, false);
    convolve(reduced, work_, reduced_, spacing * reduced.height / image.height, samples, true);
    const float sx = float(reduced.width) / image.width;
    const float sy = float(reduced.height) / image.height;
    parallelPass(image, light_, [&](float x, float y, std::size_t offset) {
      auto base = readColor(light_, offset);
      const auto halo = reduced.sampleXY(reduced_, std::nearbyint(x * sx * 256) / 256,
                                         std::nearbyint(y * sy * 256) / 256);
      const float a = base[3] / 255;
      for (int c = 0; c < 3; ++c) {
        const float value = base[c] * base[c];
        const float light = texel(halo[c]);
        const float blend = opacity * (1 - value / (255 * std::max(.255f, base[3])));
        const float v = a > 0 ? value + light * light * (1 - a + blend) : light * light;
        base[c] = std::sqrt(std::max(0.f, exposure * v));
      }
      base[3] = 255 * exposure;
      return base;
    });
  }

  void accumulate(const Sampler& image, const Sampler& reduced, Pixels src, float exposure,
                  float threshold, float radius, int passes, bool hardThreshold = false) {
    light_.resize(src.size());
    reduced_.resize(4 * reduced.width * reduced.height);
    work_.resize(reduced_.size());
    parallelPass(image, light_, [&](float, float, std::size_t offset) {
      auto base = readColor(src, offset);
      for (int c = 0; c < 4; ++c) {
        float v = base[c] / 255;
        if (c != 3 && v < threshold) v = hardThreshold ? 0 : v * (v * (.5f / threshold));
        base[c] = 255 * v * v;
      }
      return base;
    });
    // The final screen blend reads the odd ping-pong target, last written by pass three or seven.
    for (int i = 1; i <= passes; ++i) spread(image, reduced, i, exposure, radius);
  }

 public:
  // Borrow the raw glow until the next draw, for materials with their own tint and alpha.
  Pixels threePass(const Sampler& image, Pixels src) {
    if (src.size() != 4 * image.width * image.height)
      throw std::invalid_argument("Invalid three-pass glow input");
    const Sampler reduced(std::max<std::size_t>(1, image.width / 20),
                          std::max<std::size_t>(1, image.height / 20));
    accumulate(image, reduced, src, 2, 0, 500, 3);
    return light_;
  }

  enum class Backend { Bypass, CPU, Metal };

  Backend apply(const Sampler& image, Pixels src, Output out, float exposure, float quality = 1,
                float threshold = .64f, float radius = 288, bool hardThreshold = false) {
    image.validate(src, src, out, 0);
    if (!std::isfinite(quality) || quality <= 0 || quality > 1 || !std::isfinite(exposure) ||
        !std::isfinite(radius) || radius < 0 || radius > 2000 ||
        !std::isfinite(threshold) || threshold < 0 || threshold > 1)
      throw std::invalid_argument("Invalid glow parameters");
    if (exposure <= 0) {
      if (src.data() != out.data()) std::copy(src.begin(), src.end(), out.begin());
      return Backend::Bypass;
    }
    // All iterations share the two reduced targets, sized by the final pass.
    const float scale = quality * .5f;
    const Sampler reduced(std::max(1, int(image.width * scale)),
                          std::max(1, int(image.height * scale)));
#ifdef QCUT_METAL_AE_GLOW
    if (!hardThreshold && applyMetal(image, reduced, src, out, exposure, threshold, radius)) return Backend::Metal;
#endif
    accumulate(image, reduced, src, exposure, threshold, radius, 7, hardThreshold);
    parallelPass(image, out, [&](float, float, std::size_t offset) {
      auto base = readColor(src, offset);
      auto glow = readColor(light_, offset);
      glow[3] = std::max({glow[0], glow[1], glow[2]});
      for (unsigned c = 0; c < 4; ++c) base[c] += glow[c] * (1 - base[c] / 255);
      return base;
    });
    return Backend::CPU;
  }
};

}  // namespace qcut::transitions::ae
