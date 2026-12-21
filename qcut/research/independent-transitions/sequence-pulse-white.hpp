#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-raster.hpp"
#include "ae-transform.hpp"
#include "sequence-curve.hpp"
#include "sequence-light-blur.hpp"

namespace qcut::transitions {

class PulseWhite {
  using Texture = ae::MediaArchive::Texture;
  std::vector<std::uint8_t> soft_, sharp_, front_, unsharp_, diffuse_, highlight_, horizontal_, corona_;
  std::vector<float> grain_;

  static float grain(float x, float y) {
    auto fract = [](float p) { return p - std::floor(p); };
    const float a = fract(x * 1324), b = fract(y * 1324);
    const float d = std::fma(b, a + 22.22f, a * (b + 22.22f));
    return fract(((a + d) + (b + d)) * (b + d)) - .5f;
  }

  static void blur(const Sampler& image, Pixels input, Output result, float radius, float stride,
                   bool vertical, bool linear) {
    const float step =
        std::max(float(std::min(image.width, image.height)), std::max(image.width, image.height) * .5f) *
        stride / 1000;
    float weights[6]{1};
    for (int k = 1; k <= radius; ++k) weights[k] = std::exp(-3.125f * k * k / (radius * radius));
    ae::parallelPass(image, result, [&](float x, float y, std::size_t i) {
      auto c = readColor(input, i);
      if (radius < 1) return c;
      Color sum{};
      float total = 0;
      for (int j = -int(radius); j <= int(radius); ++j) {
        const float u = x + (vertical ? 0 : j * step), v = y + (vertical ? j * step : 0);
        if (u < 0 || v < 0 || u > image.width || v > image.height) continue;
        const auto value = image.sampleXY(input, u, v);
        const float w = weights[std::abs(j)];
        for (int k = 0; k < 4; ++k)
          sum[k] += w * (linear && k < 3 ? sequenceLinearLight(value[k]) : value[k]);
        total += w;
      }
      for (int k = 0; k < 4; ++k)
        c[k] = linear && k < 3 ? 255 * std::pow(sum[k] / total, 1 / 2.2f) : sum[k] / total;
      return c;
    });
  }

  static void soften(const Sampler& src, const Sampler& dst, Pixels input, Output out, bool vertical) {
    const float unit = std::min(dst.width, dst.height) / 800.f;
    std::array<float, 81> weight{};
    float normalization = 0;
    for (int i = 0; i <= 80; ++i) {
      weight[i] = std::exp(-float(i * i) / 3200);
      normalization += weight[i] * (i ? 2 : 1);
    }
    // Each pass reads one channel. Fold bilinear weights into a sparse row per destination coordinate.
    struct Tap {
      std::size_t offset;
      float weight;
    };
    const auto length = vertical ? dst.height : dst.width;
    const auto extent = vertical ? src.height : src.width;
    const auto stride = vertical ? src.width * 4 : 4;
    std::vector<std::vector<Tap>> taps(length);
    for (std::size_t j = 0; j < length; ++j) {
      auto& row = taps[j];
      const auto add = [&](std::size_t offset, float w) {
        if (w == 0) return;
        if (!row.empty() && row.back().offset == offset)
          row.back().weight += w;
        else
          row.push_back({offset, w});
      };
      for (int k = -80; k <= 80; ++k) {
        const float coord = (j + .5f + k * unit) / length;
        if (coord < 0 || coord > 1) continue;
        const float pos =
            std::clamp(std::nearbyint(coord * extent * 256) / 256 - .5f, 0.f, float(extent - 1));
        const auto a = std::size_t(pos);
        const float w = weight[std::abs(k)];
        add(a * stride, w * (1 - (pos - a)));
        add((a + 1) * stride, w * (pos - a));
      }
    }
    ae::parallelPass(dst, out, [&](float x, float y, std::size_t) {
      const auto& row = taps[std::size_t(vertical ? y : x)];
      float sum = 0;
      if (vertical) {
        const auto* p = input.data() + std::size_t(x) * 4;
        for (auto tap : row) sum += tap.weight * p[tap.offset];
      } else {
        const float pos = std::clamp(std::nearbyint(y / dst.height * src.height * 256) / 256 - .5f, 0.f,
                                     float(src.height - 1));
        const auto a = std::size_t(pos);
        const auto* p = input.data() + a * src.width * 4;
        const auto* q = input.data() + std::min(a + 1, src.height - 1) * src.width * 4;
        for (auto tap : row)
          sum += tap.weight * (p[tap.offset] + (pos - a) * (q[tap.offset] - p[tap.offset]));
      }
      return Color{sum / normalization, 0, 0, 255};
    });
  }

 public:
  PulseWhite(ae::MediaArchive&, const Texture& plate) {
    ae::checkMedia(plate.size.width == 512 && plate.size.height == 512 && plate.frames.size() == 31);
  }
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate, Pixels a, Pixels b,
              Output out, double p) {
    if (grain_.empty()) {
      const ae::RasterGrid grid(image);
      grain_.resize(image.width * image.height);
      for (std::size_t y = 0; y < image.height; ++y) {
        for (std::size_t x = 0; x < image.width; ++x) {
          const auto uv = grid.seed(x, y, false);
          grain_[y * image.width + x] = 255 * grain(uv.u, uv.v);
        }
      }
    }
    const auto mask = archive.fetch(plate, std::min(30, int(p * 30)));
    const auto src = p < .6 ? a : b;
    const float amount = sequenceCurve((p - .1) / .3, {1. / 3, 0, 2. / 3, 1}) -
                         sequenceCurve((p - .8) / .2, {1. / 3, 0, 2. / 3, 1});
    const Sampler small(std::max<std::size_t>(1, image.width / 2),
                        std::max<std::size_t>(1, image.height / 2));
    for (auto* t : {&soft_, &sharp_, &front_, &unsharp_, &diffuse_, &highlight_}) t->resize(out.size());
    horizontal_.resize(small.width * small.height * 4);
    corona_.resize(horizontal_.size());
    blur(image, src, soft_, 3, 1, false, false);
    blur(image, soft_, unsharp_, 3, 1, true, false);
    ae::parallelPass(image, sharp_, [&](float, float, std::size_t i) {
      auto c = readColor(src, i);
      for (int j = 0; j < 3; ++j) c[j] += (c[j] - unsharp_[i + j]) * amount * 1.5f;
      return c;
    });
    const auto opacity = [&](float x, float y) {
      return ae::texture(plate.size, mask, {x / image.width, y / image.height})[3] / 255;
    };
    ae::parallelPass(image, front_, [&](float x, float y, std::size_t i) {
      const float dx = x * (1 - x / image.width) * amount * .016f,
                  dy = y * (1 - y / image.height) * amount * .04f;
      auto r = image.sampleXY(sharp_, x - dx, y - dy), g = readColor(sharp_, i),
           b = image.sampleXY(sharp_, x + dx, y + dy);
      return mixColor(g, ae::quantize({r[0], g[1], b[2], (r[3] + g[3] + b[3]) / 3}), opacity(x, y));
    });
    blur(image, front_, soft_, 5 * amount, 2, false, true);
    blur(image, soft_, diffuse_, 5 * amount, 2, true, true);
    ae::parallelPass(image, unsharp_, [&](float x, float y, std::size_t i) {
      return mixColor(readColor(front_, i), readColor(diffuse_, i), opacity(x, y));
    });
    ae::parallelPass(image, highlight_, [&](float, float, std::size_t i) {
      const auto c = readColor(unsharp_, i);
      const float luma = (.299f * c[0] + .587f * c[1] + .114f * c[2]) / 255;
      return Color{255 * smoothStep(.044f, .12f, luma), 0, 0, 255};
    });
    soften(image, small, highlight_, horizontal_, false);
    soften(small, small, horizontal_, corona_, true);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float u = x / image.width, v = y / image.height;
      const float light = ae::texture(small, corona_, {u, v})[0] / 255;
      const float maskAlpha = opacity(x, y);
      constexpr Color tint{216, 219, 169};
      auto c = readColor(unsharp_, i);
      const float strength = .4f * amount * light;
      const float alpha = std::nearbyint(c[3] + strength * (255 - c[3])) / 255;
      const float noise = grain_[i / 4];
      for (int j = 0; j < 3; ++j) {
        const float glint = std::nearbyint(c[j] + (1 - c[j] / 255) * tint[j] * light * strength);
        const float screen = std::nearbyint(c[j] + maskAlpha * alpha * std::min(glint, 255 - c[j]));
        const float speck =
            std::nearbyint(std::lerp(screen, std::clamp(screen + noise, 0.f, 255.f), .6f * amount));
        c[j] = screen + maskAlpha * (1 - screen / 255) * speck;
      }
      c[3] = std::lerp(std::nearbyint(std::lerp(c[3], 255.f, maskAlpha)), 255.f, maskAlpha);
      return c;
    });
  }
};
}  // namespace qcut::transitions
