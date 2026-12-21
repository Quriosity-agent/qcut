#pragma once

#include "ae-blend.hpp"
#include "ae-transform.hpp"
#include <vector>

namespace qcut::transitions::ae {

struct DirectionalParameters {
  bool horizontal, inputB;
  float opacity;
  double intensity;
  float exposure, gamma;
};

struct DirectionalKernel {
  double scale;
  float samples;
  float sigma;
  float step;

  std::size_t reduced(std::size_t side) const {
    return std::max<std::size_t>(1, std::size_t(side * scale));
  }

  DirectionalKernel(const Sampler& image, double intensity, bool horizontal) {
    if (!std::isfinite(intensity)) throw std::invalid_argument("Non-finite blur intensity");
    const double strength = std::clamp(intensity, 0., 1000.);
    double bias, gain;
    if (strength <= 10) {
      scale = 0.8; bias = 0; gain = 1;
    } else if (strength <= 50) {
      scale = 0.7; bias = 2; gain = 0.78;
    } else if (strength <= 200) {
      scale = 0.5; bias = 10; gain = 0.66;
    } else if (strength <= 500) {
      scale = 0.25; bias = 60; gain = 0.7;
    } else {
      scale = 0.125; bias = 100; gain = 0.8;
    }
    const auto [small, large] = std::minmax(image.width, image.height);
    const double radius = strength / 1000;
    const double count = (strength * scale + bias) * gain;
    const double effective = count < 2 ? std::round(count) : count;
    samples = float(effective);
    sigma = float(radius / 3);
    const double extent = horizontal ? image.width : image.height;
    step = float(radius * std::max(double(small), large * 0.5) / extent /
                 std::max(1e-5, effective));
  }
};

#ifdef QCUT_METAL_DIRECTIONAL
bool renderDirectionalMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                            const DirectionalParameters& p, const DirectionalKernel& kernel);
#endif

class DirectionalPass {
  struct Footprint {
    std::size_t first, offset, size;
    float total;
  };

  std::vector<std::uint8_t> down_, composite_;
  std::vector<Footprint> spans_;
  std::vector<float> weights_;
  std::vector<Color> row0_, row1_;

  static float texel(float u, std::size_t size) {
    return std::clamp(std::nearbyint(u * size * 256) / 256 - 0.5f, 0.f, float(size - 1));
  }

  // Adjacent taps overlap after downsampling. Coalesce their bilinear weights once per axis.
  void prepare(const DirectionalKernel& kernel, std::size_t src, std::size_t dst) {
    spans_.resize(dst);
    weights_.clear();
    const int taps = int(kernel.samples);
    std::vector<float> curve(taps + 1, 1);
    for (int i = 1; i <= taps; ++i) {
      const float x = i * kernel.step / kernel.sigma;
      curve[i] = std::exp(-0.5f * x * x);
    }
    for (std::size_t x = 0; x < dst; ++x) {
      const float center = (x + 0.5f) / dst;
      const auto coord = [&](int i) { return std::fma(float(i), kernel.step, center); };
      const auto first = std::size_t(texel(coord(-taps), src));
      const auto end = std::min(src, std::size_t(texel(coord(taps), src)) + 2);
      Footprint span{first, weights_.size(), end - first, 0};
      weights_.resize(span.offset + span.size);
      for (int i = -taps; i <= taps; ++i) {
        const float u = coord(i);
        if (u < 0 || u > 1) continue;
        const float pixel = texel(u, src);
        const auto left = std::size_t(pixel);
        const float t = pixel - left;
        const float weight = curve[std::abs(i)];
        weights_[span.offset + left - first] += weight * (1 - t);
        if (t > 0) weights_[span.offset + left + 1 - first] += weight * t;
        span.total += weight;
      }
      spans_[x] = span;
    }
  }

  void scan(std::size_t y, std::size_t size, std::vector<Color>& row) const {
    const auto* source = down_.data() + 4 * y * size;
    for (std::size_t x = 0; x < spans_.size(); ++x) {
      const auto& span = spans_[x];
      Color color{};
      for (std::size_t j = 0; j < span.size; ++j) {
        const auto* pixel = source + 4 * (span.first + j);
        const float weight = weights_[span.offset + j];
        for (unsigned k = 0; k < 4; ++k) color[k] += pixel[k] * weight;
      }
      for (auto& v : color) v /= span.total;
      row[x] = color;
    }
  }

 public:
  void render(const Sampler& image, Pixels a, Pixels b, Output out, const DirectionalParameters& p) {
    if (!std::isfinite(p.exposure) || !std::isfinite(p.gamma) || p.gamma <= 0 ||
        !(p.opacity >= 0 && p.opacity <= 1)) throw std::invalid_argument("Invalid directional layer");
    const DirectionalKernel kernel(image, p.intensity, p.horizontal);
#ifdef QCUT_METAL_DIRECTIONAL
    if (renderDirectionalMetal(image, a, b, out, p, kernel)) return;
#endif
    const std::size_t w = p.horizontal ? image.width : image.height;
    const std::size_t h = p.horizontal ? image.height : image.width;
    const auto nx = kernel.reduced(w), ny = kernel.reduced(h);
    Pixels input = p.inputB ? b : a;
    if (p.opacity != 1) {
      composite_.resize(out.size());
      const Pixels base = p.inputB ? a : b;
      for (std::size_t i = 0; i < out.size(); i += 4) {
        storeColor(composite_, i, normal(readColor(base, i), readColor(input, i), p.opacity));
      }
      input = composite_;
    }
    down_.resize(nx * ny * 4);
    for (std::size_t y = 0; y < ny; ++y) {
      for (std::size_t x = 0; x < nx; ++x) {
        const float u = (x + 0.5f) / nx, v = (y + 0.5f) / ny;
        auto sample = texture(image, input, p.horizontal ? UV{u, v} : UV{v, u});
        // RGBA8 half steps in the downsample target round toward mid-gray.
        for (auto& value : sample) {
          value = value <= 127.5f ? std::floor(value + 0.5f) : std::ceil(value - 0.5f);
        }
        storeColor(down_, 4 * (y * nx + x), sample);
      }
    }
    prepare(kernel, nx, w);
    std::array<std::uint8_t, 256> lut;
    const float gain = std::exp2(p.exposure / 2.2f);
    for (unsigned i = 0; i < lut.size(); ++i) {
      const float value = 255 * std::pow(gain * (i / 255.f), 1 / p.gamma);
      lut[i] = std::uint8_t(std::nearbyint(std::min(value, 255.f)));
    }
    row0_.resize(w);
    row1_.resize(w);
    // The orthogonal axis only needs two adjacent filtered scanlines.
    std::size_t previous = ny;
    for (std::size_t y = 0; y < h; ++y) {
      const float v = texel((y + 0.5f) / h, ny);
      const auto low = std::size_t(v);
      if (low != previous) {
        if (previous == ny) scan(low, nx, row0_);
        else row0_.swap(row1_);
        scan(std::min(low + 1, ny - 1), nx, row1_);
        previous = low;
      }
      for (std::size_t x = 0; x < w; ++x) {
        const auto i = 4 * (p.horizontal ? y * w + x : x * h + y);
        storeColor(out, i, mixColor(row0_[x], row1_[x], v - low));
        for (unsigned k = 0; k < 3; ++k) out[i + k] = lut[out[i + k]];
      }
    }
  }
};

}  // namespace qcut::transitions::ae
