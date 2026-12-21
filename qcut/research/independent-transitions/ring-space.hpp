#pragma once

#include <vector>

#include "sampling.hpp"

namespace qcut::transitions {

class RingSpace {
  struct Ring {
    float radius;
    float shift;
    float blur;
  };
  using Rings = std::array<Ring, 6>;
  using Frame = std::vector<std::uint8_t>;
  Sampler grid;
  Sampler small;
  bool vertical;

  static float curve(double x, double x1, double y1, double x2, double y2) {
    auto coord = [](double t, double a, double b) {
      const double q = 1 - t;
      return t * (3 * q * (q * a + t * b) + t * t);
    };
    double l = 0, r = 1;
    for (int i = 0; i < 14; ++i) {
      const double t = (l + r) / 2;
      if (coord(t, x1, x2) > x)
        r = t;
      else
        l = t;
    }
    return static_cast<float>(coord((l + r) / 2, y1, y2));
  }

  Rings layers(float t, bool outgoing) const {
    constexpr float end[] = {0.77f, 0.76f, 0.74f, 0.74f, 0.78f, 0.86f};
    const float aspect = float(std::max(grid.width, grid.height)) /
                         std::min(grid.width, grid.height);
    const float fade = std::min(1.f, t / 0.7f);
    Rings rings;
    for (std::size_t i = 0; i < rings.size(); ++i) {
      const float spread = outgoing ? curve(i / 5., 0.52, 0.08, 1, 0.88)
                                    : curve(i / 5., 0.58, 0.01, 1, 0.88);
      const float radius = 0.65f + (2 * aspect - 0.65f) * spread;
      const float progress =
          outgoing ? std::min(1.f, t / end[i]) : (t + 0.6f) / 1.6f;
      const float phase =
          curve(progress, 0.85, 0, 0.41, 0.76) - (outgoing ? 0 : 1);
      const float amount = outgoing ? fade : (1 - fade) * 2;
      rings[i] = {radius, (1 + radius) * phase, i * amount / 3};
    }
    return rings;
  }

  Frame soften(Pixels image) const {
    const auto bytes = 4 * small.width * small.height;
    Frame buffer(bytes), blur(bytes);
    std::array<float, 5> kernel;
    float total = 0;
    for (int j = 0; j <= 4; ++j) {
      kernel[j] = std::exp(-float(j * j) / 60.5f);
      total += kernel[j] * (j == 0 ? 1 : 2);
    }
    auto pass = [&](const Sampler& src, Pixels pixels, Output dst,
                    bool horizontal) {
      for (std::size_t y = 0; y < small.height; ++y) {
        const float v = (y + 0.5f) / small.height;
        for (std::size_t x = 0; x < small.width; ++x) {
          const float u = (x + 0.5f) / small.width;
          Color sum{};
          for (int i = -4; i <= 4; ++i) {
            const float d = i * 0.002f;
            const auto c = src.sample(pixels, u + (horizontal ? d : 0),
                                      v + (horizontal ? 0 : d));
            const float w = kernel[std::abs(i)] / total;
            for (unsigned j = 0; j < 4; ++j) sum[j] += c[j] * w;
          }
          storeColor(dst, 4 * (y * small.width + x), sum);
        }
      }
    };
    pass(grid, image, buffer, true);
    pass(small, buffer, blur, false);
    return blur;
  }

  static float mirror(float x) { return std::abs(std::remainder(x, 2.f)); }

  Color layer(Pixels image, Pixels blur, const Rings& rings, float u, float v,
              bool outgoing) const {
    const float axis = vertical ? u : v;
    const float cross = (vertical ? v : u) - 0.5f;
    const float aspect = float(std::max(grid.width, grid.height)) /
                         std::min(grid.width, grid.height);
    const float offset = cross * 2 * aspect;
    float sampleAxis = 0, weight = 0, cover = 1, alpha = 1;
    for (std::size_t i = 0; i < rings.size(); ++i) {
      const auto& ring = rings[i];
      const float center = vertical ? ring.shift : -ring.shift;
      const float pos = mirror(axis - center * 0.5f);
      sampleAxis = std::lerp(pos, sampleAxis, i ? cover : 0.f);
      if (!outgoing || i < 5)
        weight = std::lerp(ring.blur, weight, i ? cover : 0.f);
      const float dist = axis * 2 - 1 - center;
      const float gap = ring.radius - std::sqrt(dist * dist + offset * offset);
      cover = smoothStep(0, 0.02f, gap);
      if (outgoing && i >= 4) alpha *= cover;
      if (i + 1 == rings.size()) {
        sampleAxis = std::lerp(pos, sampleAxis, cover);
        if (!outgoing) weight = std::lerp(ring.blur, weight, cover);
      }
    }
    const float x = vertical ? sampleAxis : u, y = vertical ? v : sampleAxis;
    // The reference only binds a blur source for the departing layer.
    // The incoming layer mixes with transparent black, including alpha.
    const auto soft = outgoing ? small.sample(blur, x, y) : Color{};
    auto color = mixColor(grid.sample(image, x, y), soft, weight);
    color[3] *= alpha;
    return color;
  }

 public:
  explicit RingSpace(const Sampler& sampler)
      : grid(sampler),
        small(std::max(std::size_t(1), grid.width / 2),
              std::max(std::size_t(1), grid.height / 2)),
        vertical(grid.height > grid.width) {}
  void render(Pixels a, Pixels b, Output output, float t) const {
    const auto front = layers(t, true), back = layers(t, false);
    const auto softenedA = soften(a);
    for (std::size_t y = 0; y < grid.height; ++y) {
      const float v = (y + 0.5f) / grid.height;
      for (std::size_t x = 0; x < grid.width; ++x) {
        const float u = (x + 0.5f) / grid.width;
        const auto src = layer(a, softenedA, front, u, v, true);
        const auto dst = layer(b, {}, back, u, v, false);
        storeColor(output, 4 * (y * grid.width + x),
                   mixColor(dst, src, src[3] / 255));
      }
    }
  }
};

}  // namespace qcut::transitions
