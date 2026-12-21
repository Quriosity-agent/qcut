#pragma once

#include "ae-archive.hpp"

namespace qcut::transitions {

class SequenceOptics {
  std::vector<std::uint8_t> scratch_, blurred_;
  float twist_ = .005074722f;

  struct Tap {
    std::size_t left, right;
    float fraction;
  };

  static float snap(float x) { return std::nearbyint(x * 256) / 256; }

  static void blur(const Sampler& image, Pixels src, Output dst, float spacing, bool vertical) {
    constexpr float weights[] = {.20f, .19f, .17f, .15f, .13f, .11f, .08f, .05f, .02f};
    const auto length = vertical ? image.height : image.width;
    const auto step = vertical ? image.width : 1;
    // Reuse the one-dimensional interpolation taps down each column or row.
    std::vector<std::array<Tap, 17>> kernel(length);
    for (std::size_t i = 0; i < length; ++i) {
      for (int tap = -8; tap <= 8; ++tap) {
        const auto p = std::clamp(snap(i + tap * spacing), 0.f, float(length - 1));
        const auto index = std::size_t(p);
        kernel[i][8 + tap] = {index * step, std::min(index + 1, length - 1) * step, p - index};
      }
    }
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t i) {
      const auto& taps = kernel[std::size_t(vertical ? y : x)];
      const auto base = vertical ? std::size_t(x) : std::size_t(y) * image.width;
      const auto sample = [&](const Tap& t) {
        return mixColor(readColor(src, 4 * (base + t.left)),
                        readColor(src, 4 * (base + t.right)), t.fraction);
      };
      Color sum{};
      float total = weights[0];
      for (int tap = 1; tap <= 8; ++tap) {
        const auto a = sample(taps[8 + tap]);
        const auto b = sample(taps[8 - tap]);
        total += 2 * weights[tap];
        for (unsigned k = 0; k < 3; ++k) sum[k] += (a[k] + b[k]) * weights[tap];
      }
      const auto center = readColor(src, i);
      for (unsigned k = 0; k < 3; ++k) sum[k] = (sum[k] + center[k] * weights[0]) / total;
      sum[3] = 255;
      return sum;
    });
  }

  struct Lens {
    bool first;
    float phase, twist;
    float width, height;

    Color sample(const Sampler& image, Pixels input, float u, float v) const {
      if (first) {
        constexpr float power = 3.141592f * (.7f - .5f) * 1.41421356f;
        constexpr float diagonal = .70710678f;
        const float r = std::hypot(u * width, v * height) / std::max(width, height);
        if (r > 0 && r < 2 * phase) {
          const float warped = std::tan(r * power) * diagonal / std::tan(power * diagonal);
          const float scale = 1 + (warped / r - 1) * (1 - smoothStep(0, 2 * phase, r));
          u *= scale;
          v *= scale;
        }
      } else {
        u *= 1.4f - .4f * phase;
        v *= 1.4f - .4f * phase;
        if (twist != 0) {
          const float t = std::max(0.f, 1 - std::hypot(u, v) / .6f);
          const float angle = 16 * t * t * std::sin(twist);
          const float dx = u;
          u = dx * std::cos(angle) + v * std::sin(angle);
          v = v * std::cos(angle) - dx * std::sin(angle);
        }
      }
      auto rgb = image.sampleXY(input, snap((u + .5f) * width), snap((v + .5f) * height));
      for (auto& channel : rgb) channel = std::nearbyint(channel);
      return rgb;
    }
  };

 public:
  void render(const Sampler& image, ae::MediaArchive& archive, ae::MediaArchive::Texture& plate,
              Pixels a, Pixels b, Output out, double p, bool iris) {
    const bool first = p <= .5;
    const int count = int(plate.frames.size());
    // The two halves reset their clocks before flooring. At exact boundaries
    // the second section can round down where a single continuous clock would not.
    const double section = first ? p * 2 : p * 2 - 1;
    const int local = std::min(int(section * (count / 2)), count / 2 - 1);
    const int index = (first ? 0 : count / 2) + local + (iris ? 0 : 1);
    const auto frame = archive.fetch(plate, std::min(count - 1, index));

    const float phase = float(section);
    const float pulse = section > .7 && section < .9
        ? float(std::sin(5 * 3.141592653589793 * (section - .7))) : 0;
    // Once the pulse ends the native material clears blur but keeps the last twist.
    if (iris && !first && section < .9) twist_ = .01f * pulse;
    const float strength = iris ? 2 * (first ? phase : pulse)
                                : 3 * std::max(0.f, (first ? phase : 1 - phase) - .6f);
    Pixels source = first ? a : b;
    if (strength > 0) {
      scratch_.resize(out.size());
      blurred_.resize(out.size());
      blur(image, source, scratch_, strength * 1.25f, true);
      blur(image, scratch_, blurred_, strength * 1.25f, false);
      source = blurred_;
    }

    const Lens lens{first, phase, twist_, float(image.width), float(image.height)};
    const auto& tex = plate.size;
    const float aspect = lens.width / lens.height;
    const float ratio = float(tex.width) / tex.height;
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float u = x / lens.width - .5f;
      const float v = y / lens.height - .5f;
      float tx = u, ty = v;
      auto color = iris ? lens.sample(image, source, u, v) : readColor(source, i);
      if (!iris) {
        // The eyelid is fitted by height and leaves the sides of ultrawide frames uncovered.
        tx *= aspect / ratio;
        if (tx < -.5f || tx >= .5f) {
          color[3] = 255;
          return color;
        }
      } else if (aspect > 1) {
        tx = v / (aspect * ratio);
        ty = -u;
      } else if (aspect < 1) {
        tx *= aspect / ratio;
      } else {
        ty *= ratio;
      }
      const auto fg = tex.sampleXY(frame, snap((tx + .5f) * tex.width), snap((ty + .5f) * tex.height));
      color = mixColor(color, fg, fg[3] / 255);
      color[3] = 255;
      return color;
    });
  }
};

}  // namespace qcut::transitions
