#pragma once

#include "ae-aperture.hpp"
#include "ae-blend.hpp"
#include "ae-blur.hpp"
#include "ae-raster.hpp"
#include <string>

namespace qcut::transitions {

class ComplexBlur {
  Sampler image_;
  AEInputs input_;
  std::string id_;
  std::vector<std::uint8_t> temp_, low_;

  void soften(Pixels src, Output dst, const ae::ApertureSettings& p, bool vertical) const {
    std::vector<float> weights{1};
    float norm = 1;
    for (unsigned i = 1; i <= p.radius; ++i) {
      const float z = 3.75f * i / p.radius;
      weights.push_back(std::exp(-.5f * z * z));
      norm += 2 * weights.back();
    }
    ae::parallelPass(image_, dst, [&](float x, float y, std::size_t offset) {
      Color sum = readColor(src, offset);
      const float u = x / image_.width, v = y / image_.height;
      for (std::size_t i = 1; i < weights.size(); ++i) {
        const float dx = vertical ? 0 : i * p.pixelX, dy = vertical ? i * p.pixelY : 0;
        const auto lo = ae::texture(image_, src, {u - dx, v - dy});
        const auto hi = ae::texture(image_, src, {u + dx, v + dy});
        for (unsigned k = 0; k < 4; ++k) sum[k] += weights[i] * (lo[k] + hi[k]);
      }
      for (auto& channel : sum) channel /= norm;
      return sum;
    });
  }

  Color bokeh(Pixels src, ae::UV center, const ae::Aperture& plan) const {
    const auto& p = plan.settings;
    if (!p.count) return ae::texture(image_, src, center);
    Color sum{}, peak{}, norm{.4f, .4f, .4f, .4f};
    for (unsigned i = 0; i < p.count; ++i) {
      const auto d = plan.points[i];
      const auto tap = ae::texture(image_, src, {center.u + d.u, center.v + d.v});
      const float fill = i < p.interior ? p.region : 1;
      for (unsigned k = 0; k < 4; ++k) {
        const float c = tap[k] / 255, fourth = c * c * (c * c);
        const float weight = (.4f + 539.45f * fourth * fourth * c) * fill;
        peak[k] = std::max(peak[k], c * (.7f + .3f * fill));
        sum[k] += weight * c;
        norm[k] += weight;
      }
    }
    for (unsigned k = 0; k < 4; ++k) {
      const float avg = sum[k] / norm[k];
      sum[k] = 255 * std::lerp(avg, peak[k], std::min(1.f, avg * 2));
    }
    return sum;
  }

  Color shutter(Pixels src, ae::UV seed, const ae::ApertureSettings& p) const {
    std::array<ae::UV, 6> path;
    for (unsigned i = 0; i < 6; ++i) {
      path[i] = {.5f + (seed.u - .5f) / p.scale[i],
                 .5f + (seed.v - .5f - p.shift[i]) / (p.uniform ? p.scale[i] : 1)};
    }
    Color sum{};
    for (unsigned k = 0; k < 12; ++k) {
      const float jitter = ae::jitter(k + seed.u, k * seed.v);
      const float t = (k / 11.f + jitter / 12) * 5;
      const int lo = std::clamp(int(t), 0, 4);
      const auto a = path[lo], b = path[lo + 1];
      const auto u = ae::mirror(std::lerp(a.u, b.u, t - lo));
      const auto v = ae::mirror(std::lerp(a.v, b.v, t - lo));
      ae::accumulate(sum, ae::texture(image_, src, {u, 1 - v}));
    }
    for (auto& channel : sum) channel /= 12;
    return sum;
  }

  void renderCPU(Pixels a, Pixels b, Output out, const ae::Aperture& plan) {
    const auto& p = plan.settings;
    temp_.resize(out.size());
    Pixels src = p.alpha == 0 ? b : a;
    if (p.alpha > 0 && p.alpha < 1) {
      ae::parallelPass(image_, out, [&](float, float, std::size_t i) {
        return ae::normal(readColor(b, i), readColor(a, i), p.alpha);
      });
      src = out;
    }
    soften(src, temp_, p, true);
    soften(temp_, out, p, false);
    const Sampler low(plan.width, plan.height);
    low_.resize(4 * low.width * low.height);
    ae::parallelPass(low, low_, [&](float x, float y, std::size_t) {
      return bokeh(out, {x / low.width, y / low.height}, plan);
    });
    ae::parallelPass(image_, p.motion ? Output(temp_) : out, [&](float x, float y, std::size_t) {
      auto value = ae::texture(low, low_, {x / image_.width, y / image_.height});
      for (auto& c : value) c = std::floor(c + (c < 128 ? 17.f : 15.f) / 32);
      for (unsigned k = 0; k < 3; ++k) value[k] *= p.exposure;
      return value;
    });
    if (!p.motion) return;
    const ae::RasterGrid grid(image_);
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t) {
      return shutter(temp_, grid.seed(std::size_t(x), std::size_t(y), true), p);
    });
  }

 public:
  static bool supports(std::string_view id) {
    return id == "star-zoom" || id == "square-blur-ii" ||
           id == "glow-zoom" || id == "vertical-stretch";
  }

  ComplexBlur(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), id_(id) {
    if (!supports(id)) throw std::invalid_argument("Unknown complex blur");
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    input_.prepare(a, b);
    const auto plan = ae::apertureAt(id_, image_, progress);
    // A subpixel render target produces an empty plate.
    if (plan.width == 0 || plan.height == 0) {
      std::fill(out.begin(), out.end(), 0);
      return;
    }
#ifdef QCUT_METAL_APERTURE
    if (ae::renderApertureMetal(image_, a, b, out, plan)) return;
#endif
    renderCPU(a, b, out, plan);
  }
};

}  // namespace qcut::transitions
