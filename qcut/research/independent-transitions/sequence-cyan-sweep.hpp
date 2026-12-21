#pragma once

#include "ae-archive.hpp"
#include "ae-transform.hpp"
#include "ae-blend.hpp"
#include "sequence-color-cube.hpp"

namespace qcut::transitions {

// Depth-less scans use a constant, far-plane depth. This turns four glow
// passes into scalar operations, but the render targets still quantize each pass.
class CyanSweep {
  using Texture = ae::MediaArchive::Texture;
  Texture grade_;
  std::vector<std::uint8_t> scan_, shifted_, blur_;
  unsigned tick_ = 0;

  static float ridge(float v, float midpoint = .5f) {
    return smoothStep(0, midpoint, v) - smoothStep(midpoint, 2 * midpoint, v);
  }
  static Color flash(float edge) {
    auto base = ae::quantize({0, .4f * edge * 255, edge * 255, 255});
    for (int j = 0; j < 3; ++j) base[j] = std::nearbyint(base[j] * .4f);
    auto halo = base;
    for (float limit : {.5f, .2f, 0.f, 0.f}) {
      const float y = (halo[1] * .587f + halo[2] * .114f) / 255;
      const float gain = 1.915f * smoothStep(limit - .5f, limit, y);
      for (int j = 1; j < 3; ++j) halo[j] = std::min(255.f, std::nearbyint(halo[j] * gain));
    }
    const float g = base[1] + 2 * halo[1], b = base[2] + 2 * halo[2];
    const float green = 1.6f * (1.22f * (g - b / 15) - .22f * b);
    return {.24f * b, 1.2f * (.8f * green + .2f * b), 1.92f * b, 255};
  }
  static void diffuse(const Sampler& image, Pixels input, Pixels matte, Output out, bool vertical) {
    constexpr float kernel[]{1, 1, .923116f, .835270f, .726149f};
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      auto c = readColor(input, i);
      if (c[3] > 0) {
        auto sum = c;
        for (int k = 1; k < 5; ++k) {
          const float dx = vertical ? 0 : k * image.width / 1440.f;
          const float dy = vertical ? k * image.height / 1440.f : 0;
          const auto a = image.sampleXY(input, x + dx, y + dy),
                     b = image.sampleXY(input, x - dx, y - dy);
          for (int j = 0; j < 3; ++j) sum[j] += (a[j] + b[j]) * kernel[k];
        }
        for (int j = 0; j < 3; ++j) c[j] = std::lerp(c[j], sum[j] / 7.929466f, c[3] / 255);
      }
      if (vertical) {
        c[3] = matte[i + 3];
        for (int j = 0; j < 3; ++j) c[j] *= c[3] / 255;
      }
      return c;
    });
  }

 public:
  CyanSweep(ae::MediaArchive& archive, const Texture& plate) : grade_(archive.readTexture()) {
    ae::checkMedia(plate.size.width == 500 && plate.size.height == 500 && plate.frames.size() == 30 &&
                   grade_.size.width == 512 && grade_.size.height == 512 && grade_.frames.size() == 1);
  }
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate, Pixels a, Pixels b,
              Output out, double p) {
    // The noise sprite advances per rendered frame. Native endpoint holds skip updates.
    tick_ = p > 0 ? (tick_ + 1) % 30 : 0;
    const auto noise = archive.fetch(plate, tick_);
    const auto lut = archive.fetch(grade_, 0);
    scan_.resize(out.size());
    shifted_.resize(out.size());
    blur_.resize(out.size());
    const float t = p;
    const float left = smoothStep(t, t + .3f, 1);
    const float edge = ridge(left);
    const Color glow = flash(edge);
    const float fade = (1 - t) / .8f;
    const float ease = t < .2f ? smoothStep(0, .2f, t) : smoothStep(0, 1, fade * fade);
    const float jitter = .04f * ease * std::sin(47.1238898 * p) * ridge(smoothStep(t - .4f, t + .6f, 1));
    const float strength = smoothStep(0, .5f, 1 - t);
    const float shift = ridge(smoothStep(t - .18f, t + .24f, 1)) * (p > .95  ? 0
                                                                    : p > .8 ? strength * strength
                                                                             : strength);
    const float scatter = t <= .88f ? ridge(edge, .4f) : 0;
    const float cs = std::cos(2.355 * p), sn = std::sin(2.355 * p),
                size = 1.3f * std::max(image.width, image.height);
    ae::parallelPass(image, scan_, [&](float x, float y, std::size_t) {
      const float u = x / image.width + jitter, v = y / image.height + jitter;
      auto first = sequenceColorCube(lut, image.sample(a, u, v), 1);
      auto second = sequenceColorCube(lut, image.sample(b, u, v), 1);
      auto c = mixColor(second, first, left);
      for (int i = 0; i < 3; ++i) c[i] += glow[i];
      return c;
    });
    ae::parallelPass(image, shifted_, [&](float x, float y, std::size_t i) {
      if (shift == 0 && scatter == 0) {
        auto c = readColor(scan_, i);
        c[3] = 0;
        return c;
      }
      const float dx = (2 * x - image.width) / size, dy = (2 * y - image.height) / size;
      const float u = ae::mirror(1 + cs * dx - sn * dy), v = ae::mirror(1 + sn * dx + cs * dy);
      const float d = .05f * (2 * plate.size.sample(noise, u, v)[0] / 255 - 1);
      const auto color = [&](float k) {
        return image.sample(scan_, ae::mirror(x / image.width + d * k),
                            ae::mirror(y / image.height - d * k));
      };
      auto c = color(shift);
      c[0] = std::lerp(c[0], color(2.01f * scatter)[2], .3f * scatter);
      c[1] = std::lerp(c[1], color(-3.015f * scatter)[2], .3f * scatter);
      c[3] = shift * 255;
      return c;
    });
    diffuse(image, shifted_, b, blur_, false);
    diffuse(image, blur_, b, out, true);
  }
};
}  // namespace qcut::transitions
