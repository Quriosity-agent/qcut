#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "sequence-pipeline.hpp"
#include "ae-transform.hpp"
#include "sequence-curve.hpp"
#include "sequence-lightning-field.hpp"

namespace qcut::transitions {

inline float lightningGate(double tick) {
  // Tangent speeds are per second. The authoring clock guards the mean rate
  // before normalizing the handles, even for a full-range gate.
  constexpr double rate = 30. / 12 + .0001;
  constexpr double out = .167715979584394, in = .408727294452398;
  constexpr ae::Easing ease{out, 1.5 * out / rate, 1 - in, 1 - 1.62672708400115 * in / rate};
  return 255 * (1.0001 - sequenceCurve((tick - 20) / 12, ease));
}

inline Color lightningComposite(Color c, const Color& halo, const Color& glow, float gain) {
  for (int j = 0; j < 3; ++j) {
    // The screen pass has zero opacity. Both complements still round
    // before the additive bolt, which can land on a half byte.
    const float base = 1 - (1 - c[j] / 255);
    const float lit = std::fma(halo[j] / 255, gain, base);
    c[j] = sequence::toByte(std::min(1.f, lit + glow[j] / 255) * (halo[3] / 255));
  }
  c[3] = 255;
  return c;
}

class Lightning {
  using Texture = ae::MediaArchive::Texture;
  LightningField shutter_{LightningField::Pass::Shutter}, warp_{LightningField::Pass::Warp};
  LightningField mask_{LightningField::Pass::Mask}, grain_{LightningField::Pass::Grain};

  using Frame = std::vector<std::uint8_t>;
  Frame work_, scratch_, edges_, light_;

  static float luma(Color c) {
    return c[0] * .299f + c[1] * .587f + c[2] * .114f;
  }

  static void soften(const Sampler& src, const Sampler& dst, Pixels input, Output output,
                     float radius, float step, bool vertical) {
    std::array<float, 13> weights{};
    int n = int(radius * .8f);
    float total = 1;
    for (int k = 1; k <= n; ++k) {
      weights[k] = std::exp(-3.125f * k * k / (radius * radius));
      total += 2 * weights[k];
    }
    ae::parallelPass(dst, output, [&](float x, float y, std::size_t) {
      const float u = x / dst.width * src.width;
      const float v = (dst.height - y) / dst.height * src.height;
      auto sample = [&](float x, float y) {
        const float sx = std::floor(x * 256 + .5f) / 256;
        const float sy = std::floor(y * 256 + .5f) / 256;
        return sequence::texel(src.sampleXY(input, sx, src.height - sy));
      };
      Color result = sample(u, v);
      for (int k = 1; k <= n; ++k) {
        const float s = step * k;
        const float dx = vertical ? 0 : s, dy = vertical ? s : 0;
        const auto left = sample(u - dx, v - dy);
        const auto right = sample(u + dx, v + dy);
        for (int c = 0; c < 4; ++c) result[c] += weights[k] * (left[c] + right[c]);
      }
      for (float& value : result) value = sequence::toByte((value / total) / 255);
      return result;
    });
  }

  static void morphology(const Sampler& plane, Pixels src, Output out, float dx, float dy, bool dilate) {
    ae::parallelPass(plane, out, [&](float x, float y, std::size_t i) {
      auto center = readColor(src, i);
      float best = luma(center);
      if (!dilate && best == 0) return center;
      for (int a : {-1, 0, 1}) {
        for (int b : {-1, 0, 1}) {
          auto c = sequence::sampleXY(plane, src, x + a * dx, y + b * dy);
          float level = luma(c);
          if (dilate ? level > best : level < best) {
            best = level;
            for (int k = 0; k < 3; ++k) center[k] = c[k];
          }
        }
      }
      return sequence::toBytes(center);
    });
  }

  void illuminate(const Sampler& image, const Sampler& plane, Pixels a, Pixels b, float alpha,
                  double t) {
    warp_.prepare(plane, t / 69);
    grain_.prepare(image, t / 69);
    const int count = 4 * plane.width * plane.height;
    edges_.resize(count);
    light_.resize(count);
    scratch_.resize(count);
    work_.resize(a.size());
    const float unit = float(std::max(image.width, image.height)) / 1280;
    const float sx = unit * plane.width / image.width, sy = unit * plane.height / image.height;
    const float low = lightningGate(t);
    const float high = 255 * (1 - sequenceCurve((t - 41) / 22, {.4953713, 0, .5344734, 1}));
    ae::parallelPass(image, work_, [&](float, float, std::size_t i) {
      return mixColor(readColor(a, i), readColor(b, i), alpha);
    });
    soften(image, plane, work_, scratch_, 5, unit, false);
    soften(plane, plane, scratch_, edges_, 5, sy, true);
    ae::parallelPass(plane, edges_, [&](float, float, std::size_t i) {
      auto c = readColor(edges_, i);
      if (luma(c) < low) c[0] = c[1] = c[2] = 0;
      return c;
    });
    ae::parallelPass(plane, scratch_, [&](float x, float y, std::size_t i) {
      auto c = readColor(edges_, i);
      const auto border = [&](int a, int b) {
        // The Sobel kernel uses the full coefficients. The low/high gates
        // and the morphology passes use the three-decimal luma above.
        const auto c = sequence::sampleXY(plane, edges_, x + a * 2 * sx, y + b * 2 * sy);
        return .298912f * c[0] + .586611f * c[1] + .114478f * c[2];
      };
      const float v = luma(c);
      if (v >= 70 && v < high) {
        const float tl = border(-1, -1), tr = border(1, -1), bl = border(-1, 1), br = border(1, 1);
        const float gx = tl + bl - tr - br + 2 * (border(-1, 0) - border(1, 0));
        const float gy = tl + tr - bl - br + 2 * (border(0, -1) - border(0, 1));
        if (std::abs(gx) + std::abs(gy) >= .7f * 255) return c;
      }
      return Color{0, 0, 0, c[3]};
    });
    morphology(plane, scratch_, edges_, 2 * sx, 2 * plane.height / 1280.f, true);
    morphology(plane, edges_, scratch_, plane.width / 960.f, sy, false);
    const auto distort = [&](Pixels source, float x, float y, float a, float b, float scale) {
      const float u = x / plane.width, v = 1 - y / plane.height;
      const float dx = warp_((u - .503f) * a + .503f, (v - .503f) * a + .503f);
      const float dy = warp_((u - .5f) * b + .5f, (v - .5f) * b + .5f);
      return sequence::sample(plane, source, {ae::mirror(u + dx * scale * sx / plane.width),
                                               ae::mirror(1 - v - dy * scale * sy / plane.height)});
    };
    ae::parallelPass(plane, edges_, [&](float x, float y, std::size_t) {
      return sequence::toBytes(distort(scratch_, x, y, 36.4f, 40.4f, 19.2f));
    });
    ae::parallelPass(plane, light_, [&](float x, float y, std::size_t) {
      const auto c = distort(edges_, x, y, 550, 500, 1.024f);
      const float gain = smoothStep(.1f, .55f, mask_(x / plane.width * 30, (1 - y / plane.height) * 30));
      const float v = luma(c) * gain;
      return sequence::toBytes(Color{v * .3980695f, v * .7516162f, v * .9781964f, c[3]});
    });
    soften(plane, plane, light_, scratch_, 15, 2 * sx, false);
    soften(plane, plane, scratch_, edges_, 15, 2 * sy, true);
    ae::parallelPass(plane, light_, [&](float, float, std::size_t i) {
      auto c = readColor(light_, i);
      for (int k = 0; k < 3; ++k) {
        const float blur = edges_[i + k];
        const float hot = c[k] + .03f * (c[k] - blur);
        c[k] = hot + (255 - hot) * (2 * blur / 255);
      }
      return c;
    });
  }

 public:
  Lightning(ae::MediaArchive&, const Texture& plate) {
    ae::checkMedia(plate.size.width == 512 && plate.size.height == 512 && plate.frames.size() == 69);
  }
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& atlas, Pixels a, Pixels b,
              Output out, double p) {
    const auto plate = archive.fetch(atlas, std::min(68, int(p * 69)));
    const double t = p * 69;
    const float alpha = sequenceCurve((t - 19) / 24, {.644490795, 0, .66666667, 1});
    const float shift = t < 42 ? sequenceCurve((t - 23) / 19, {1./6, .19791617, .52, 1})
                               : 1 - sequenceCurve((t - 42) / 26, {.43489192, 0, .40304725, 1});
    const float extent = std::max(image.width, image.height);
    const Sampler plane(std::max(1, int(image.width * .7)), std::max(1, int(image.height * .7)));
    const bool active = (t > 20 && t < 63) || !AEInputs::opaque(a) || !AEInputs::opaque(b);
    if (active) illuminate(image, plane, a, b, alpha, t);
    const float angle = -200 * ae::radians * p;
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float u = x / image.width, v = 1 - y / image.height;
      Color c;
      if (shift == 0) {
        c = ae::quantize(mixColor(readColor(a, i), readColor(b, i), alpha));
      } else {
        const float h = shutter_((u - .503f) * 16.4f + .503f, (v - .503f) * 16.4f + .503f);
        const float k = shutter_((u - .5f) * 20.4f + .5f, (v - .5f) * 20.4f + .5f);
        const float dx = (h * std::cos(angle) - k * std::sin(angle)) * .01f * shift * extent;
        const float dy = (h * std::sin(angle) + k * std::cos(angle)) * .01f * shift * extent;
        const ae::UV pos{ae::mirror((x + dx) / image.width), ae::mirror((y - dy) / image.height)};
        const auto ca = sequence::sample(image, a, pos), cb = sequence::sample(image, b, pos);
        for (int j = 0; j < 4; ++j)
          c[j] = sequence::toByte(rgba8::mix(ca[j] / 255, cb[j] / 255, alpha));
      }
      const auto glow = sequence::sample(atlas.size, plate,
                                         {.5f + (x - image.width * .5f) / extent,
                                          .5f + (y - image.height * .5f) / extent});
      const auto halo = active ? sequence::sample(plane, light_, {u, 1 - v}) : Color{0, 0, 0, c[3]};
      // Grain uses the final upright row origin, unlike both displacement passes.
      const float gain = halo[0] + halo[1] + halo[2] > 0
                             ? 1 + .2f * grain_(u * 700.3f, (1 - v) * 813.4f)
                             : 1;
      return lightningComposite(c, halo, glow, gain);
    });
  }
};

}  // namespace qcut::transitions
