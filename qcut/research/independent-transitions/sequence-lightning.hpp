#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-transform.hpp"
#include "sequence-curve.hpp"

namespace qcut::transitions {

class Lightning {
  using Texture = ae::MediaArchive::Texture;
  static float field(float x, float y, int kind, float time) {
    const float u = std::floor(x), v = std::floor(y);
    const auto lattice = [&](float a, float b) {
      const auto phase = [&](float k, float l) { return std::sin(std::fma(l, b, k * a)); };
      if (kind == 2)
        return .5f * std::abs(std::cos(358.5453123f * phase(62.9899f, 78.2331f)) +
                               std::cos(598.5453129f * phase(52.9893f, 48.2339f)));
      const float rate = phase(62.9898f, 78.233f);
      const float k = (kind == 0 ? 45918.5453123f : 4598.5453123f) * rate;
      const float l = kind == 3 ? 498.5453123f * rate + 5.3f * time : k + 10 * (kind ? time : 1);
      return .5f * (std::cos(k) + std::cos(l));
    };
    const float p = smoothStep(0, 1, x - u), q = smoothStep(0, 1, y - v);
    return std::lerp(std::lerp(lattice(u, v), lattice(u + 1, v), p),
                     std::lerp(lattice(u, v + 1), lattice(u + 1, v + 1), p), q);
  }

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
      x *= float(src.width) / dst.width;
      y *= float(src.height) / dst.height;
      Color result = src.sampleXY(input, x, y);
      for (int k = 1; k <= n; ++k) {
        const float s = std::nearbyint(step * k * 256) / 256;
        const float dx = vertical ? 0 : s, dy = vertical ? s : 0;
        const auto left = src.sampleXY(input, x - dx, y - dy);
        const auto right = src.sampleXY(input, x + dx, y + dy);
        for (int c = 0; c < 4; ++c) result[c] += weights[k] * (left[c] + right[c]);
      }
      for (float& value : result) value /= total;
      return result;
    });
  }

  static void morphology(const Sampler& plane, Pixels src, Output out, float dx, float dy, bool dilate) {
    ae::parallelPass(plane, out, [&](float x, float y, std::size_t i) {
      auto center = readColor(src, i);
      float best = luma(center);
      for (int a : {-1, 0, 1}) {
        for (int b : {-1, 0, 1}) {
          auto c = plane.sampleXY(src, x + a * dx, y + b * dy);
          float level = luma(c);
          if (dilate ? level > best : level < best) {
            best = level;
            for (int k = 0; k < 3; ++k) center[k] = c[k];
          }
        }
      }
      return center;
    });
  }

  void illuminate(const Sampler& image, const Sampler& plane, Pixels a, Pixels b, float alpha,
                  double t) {
    const float progress = t / 69;
    const int count = 4 * plane.width * plane.height;
    edges_.resize(count);
    light_.resize(count);
    scratch_.resize(count);
    work_.resize(a.size());
    const float unit = float(std::max(image.width, image.height)) / 1280;
    const float sx = unit * plane.width / image.width, sy = unit * plane.height / image.height;
    const float low = 255 * (1.0001f - sequenceCurve((t - 20) / 12, {.16771598, .10062556, .5912727, .734052}));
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
        return luma(plane.sampleXY(edges_, x + a * 2 * sx, y + b * 2 * sy));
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
      const float dx = field((u - .503f) * a + .503f, (v - .503f) * a + .503f, 1, progress);
      const float dy = field((u - .5f) * b + .5f, (v - .5f) * b + .5f, 1, progress);
      return ae::texture(plane, source, {ae::mirror(u + dx * scale * sx / plane.width),
                                         ae::mirror(1 - v - dy * scale * sy / plane.height)});
    };
    ae::parallelPass(plane, edges_, [&](float x, float y, std::size_t) {
      return distort(scratch_, x, y, 36.4f, 40.4f, 19.2f);
    });
    ae::parallelPass(plane, light_, [&](float x, float y, std::size_t) {
      const auto c = distort(edges_, x, y, 550, 500, 1.024f);
      const float gain = smoothStep(.1f, .55f, field(x / plane.width * 30, (1 - y / plane.height) * 30,
                                                    2, progress));
      const float v = luma(c) * gain;
      return Color{v * .3980695f, v * .7516162f, v * .9781964f, c[3]};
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
      auto c = mixColor(readColor(a, i), readColor(b, i), alpha);
      if (shift > 0) {
        const float h = field((u - .503f) * 16.4f + .503f, (v - .503f) * 16.4f + .503f, 0, p);
        const float k = field((u - .5f) * 20.4f + .5f, (v - .5f) * 20.4f + .5f, 0, p);
        const float dx = (h * std::cos(angle) - k * std::sin(angle)) * .01f * shift * extent;
        const float dy = (h * std::sin(angle) + k * std::cos(angle)) * .01f * shift * extent;
        const ae::UV pos{ae::mirror((x + dx) / image.width), ae::mirror((y - dy) / image.height)};
        c = mixColor(ae::texture(image, a, pos), ae::texture(image, b, pos), alpha);
      }
      c = ae::quantize(c);
      const auto glow = ae::texture(atlas.size, plate,
                                   {.5f + (x - image.width * .5f) / extent,
                                    .5f + (y - image.height * .5f) / extent});
      if (active) {
        const auto halo = ae::texture(plane, light_, {u, 1 - v});
        const float gain = 1 + .2f * field(u * 700.3f, v * 813.4f, 3, p);
        for (int j = 0; j < 3; ++j) c[j] += halo[j] * gain;
        c[3] = halo[3];
      }
      for (int j = 0; j < 3; ++j) c[j] = std::min(255.f, c[j] + glow[j]) * (c[3] / 255);
      c[3] = 255;
      return c;
    });
  }
};

}  // namespace qcut::transitions
