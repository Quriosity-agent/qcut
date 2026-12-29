#pragma once

#include "ae-inputs.hpp"
#include "sampling.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <numbers>
#include <stdexcept>
#include <string_view>

namespace qcut::transitions {

class Blend {
 public:
  Blend(std::size_t width, std::size_t height, std::string_view preset)
      : image_(width, height), kind_(lookup(preset)) {
    if (kind_ == Kind::invalid) throw std::invalid_argument("Unknown blend preset");
  }
  static bool supports(std::string_view preset) {
    return lookup(preset) != Kind::invalid;
  }

  void render(Pixels a, Pixels b, Output out, double progress) const {
    image_.validate(a, b, out, progress);
    if (progress == 0 || progress == 1) {
      const auto src = progress == 0 ? a : b;
      std::copy(src.begin(), src.end(), out.begin());
      return;
    }
    const float t = timeProgress(progress);
    if (kind_ == Kind::dissolve || kind_ == Kind::overlay) {
      AEInputs inputs;
      inputs.prepare(a, b);
      return blend(a, b, out, t, kind_);
    }
    const float pulse = 2 * std::min(t, 1 - t);
    const float bend = pulse * pulse * pulse;
    const float twist = (t < 0.5f ? -2.5f : 2.5f) * std::numbers::pi_v<float> * bend;
    const float w = static_cast<float>(image_.width);
    const float h = static_cast<float>(image_.height);
    const float radius = std::hypot(w, h) * (0.5f + 0.275f * bend);
    const float block = t < 0.5f ? 1 + 198 * t : 100 - 198 * (t - 0.5f);
    const float inverseBlock = 1 / block;
    const float ramp = 0.5f * std::exp2(10 * (pulse - 1));
    const float weight = t < 0.5f ? ramp : 1 - ramp;
    const float leave = 1 - std::exp2(-10 * t);
    const float fadeA = smoothStep(0, 0.5f, t);
    const float fadeB = smoothStep(0.5f, 1, t);

    for (std::size_t y = 0; y < image_.height; ++y) {
      const float v = (y + 0.5f) / h;
      for (std::size_t x = 0; x < image_.width; ++x) {
        const std::size_t offset = (y * image_.width + x) * 4;
        const float u = (x + 0.5f) / w;
        const Color src = readColor(a, offset);
        const Color dst = readColor(b, offset);
        Color result{};
        switch (kind_) {
          case Kind::luma:
            result = luma(src) <= 255 * t ? dst : src;
            break;
          case Kind::color: {
            const float difference = std::abs((src[0] + src[1] + src[2]) -
                                              (dst[0] + dst[1] + dst[2]));
            const float alpha = std::clamp(2 - difference / (765 * t), 0.f, 1.f);
            result = opaqueMix(src, dst, alpha);
            break;
          }
          case Kind::morph: {
            const float z = src[2] + dst[2] - 510;
            const float du = (z + src[0] + dst[0]) / 5100;
            const float dv = (z + src[1] + dst[1]) / 5100;
            result = mixColor(image_.sample(a, u + t * du, v + t * dv),
                              image_.sample(b, u - (1 - t) * du, v - (1 - t) * dv), t);
            break;
          }
          case Kind::displace: {
            const Color incoming = image_.sample(b,
                u + (1 - weight) * (0.231f - src[0] * (0.37f / 255)),
                v + (1 - weight) * (0.231f - src[1] * (0.37f / 255)));
            Color dark = image_.sample(a,
                u + leave * (0.165f - dst[0] * (0.17f / 255)),
                v + leave * (0.165f - dst[1] * (0.17f / 255)));
            for (int c = 0; c < 3; ++c) dark[c] = std::min(dark[c], incoming[c]);
            const float light = 2 * luma(dark);
            result = mixColor(mixColor(src, {light, light, light, 510}, fadeA),
                              mixColor(incoming, dst, fadeB), weight);
            break;
          }
          case Kind::mosaic: {
            const float mx = grid(x + 0.5f, w, block, inverseBlock);
            const float my = grid(y + 0.5f, h, block, inverseBlock);
            result = mixColor(image_.sample(a, mx, my), image_.sample(b, mx, my), t);
            break;
          }
          case Kind::swirl: {
            const float dx = x + 0.5f - w * 0.5f;
            const float dy = y + 0.5f - h * 0.5f;
            const float theta = twist * (1 - std::hypot(dx, dy) / radius);
            const float zoom = 1 - 0.5f * bend;
            const float c = zoom * std::cos(theta);
            const float s = zoom * std::sin(theta);
            result = image_.sample(a,
                0.5f + (c * dx - s * dy) / w, 0.5f + (s * dx + c * dy) / h);
            break;
          }
          default: throw std::logic_error("Unknown blend preset");
        }
        storeColor(out, offset, result);
      }
    }
  }

 private:
  enum class Kind { overlay, dissolve, luma, color, morph, displace, mosaic, swirl, invalid };
  static Kind lookup(std::string_view name) {
    constexpr std::array<std::string_view, static_cast<std::size_t>(Kind::invalid)> names{
        "overlay", "dissolve", "luma-wipe", "color-dissolve", "color-morph",
        "color-displace", "mosaic", "swirl"};
    return static_cast<Kind>(std::find(names.begin(), names.end(), name) - names.begin());
  }

  // Evaluate half-block ties in pixels before normalizing the sample.
  static float grid(float pixel, float size, float block, float inverseBlock) {
    const float cell = (pixel - size * 0.5f) * inverseBlock;
    return 0.5f + (block / size) * std::ceil(cell - 0.5f);
  }

  static float luma(const Color& c) {
    return c[0] * 0.299f + c[1] * 0.587f + c[2] * 0.114f;
  }

  static Color opaqueMix(Color a, Color b, float t) {
    Color result = mixColor(a, b, t);
    result[3] = 255;
    return result;
  }

  static float normalizedMix(float src, float dst, float t) {
    return std::fma(t, dst, std::fma(-t, src, src));
  }

  static std::uint8_t toByte(float value) {
    // Preserve the normalized FMAs and the final double scale at half-byte ties.
    return static_cast<std::uint8_t>(std::nearbyint(255.0 * value));
  }

  static float overlay(float src, float dst, float t) {
    const float sum = std::min(1.f, src + dst);
    if (t <= .5f) return std::fma(1 - 2 * t, src, 2 * t * sum);
    const float amount = 2 * t - 1;
    const float contrast = sum < .5f ? 2 * sum * dst
                                     : std::fma(-2 * (1 - sum), 1 - dst, 1.f);
    return normalizedMix(normalizedMix(sum, contrast, amount), dst, amount);
  }

  static void blend(Pixels a, Pixels b, Output out, float t, Kind kind) {
    const float alpha = std::max(0.f, 2 * t - 1);
    for (std::size_t i = 0; i < out.size(); i += 4) {
      for (std::size_t k = i; k < i + 3; ++k) {
        const float src = a[k] / 255.f;
        const float dst = b[k] / 255.f;
        out[k] = toByte(kind == Kind::overlay ? overlay(src, dst, t)
                                              : normalizedMix(src, dst, t));
      }
      out[i + 3] = kind == Kind::overlay
          ? toByte(normalizedMix(a[i + 3] / 255.f, b[i + 3] / 255.f, alpha))
          : 255;
    }
  }

  Sampler image_;
  Kind kind_;
};

}  // namespace qcut::transitions
