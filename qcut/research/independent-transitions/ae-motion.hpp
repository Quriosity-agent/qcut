#pragma once

#include "ae-blur.hpp"
#include "ae-mask.hpp"
#include "ae-raster.hpp"

namespace qcut::transitions::ae {

struct Shutter {
  std::array<float, 6> offsets{};
  unsigned taps = 8;

  Shutter() = default;

  Shutter(float position, float previousPosition, float anchor, float previousAnchor,
          double start, double duration) {
    for (std::size_t i = 0; i < offsets.size(); ++i) {
      const double weight = start + duration * (double(i) / (offsets.size() - 1));
      const auto interpolate = [weight](float current, float previous) {
        return (previous - 0.5f) * float(1 - weight) + (current - 0.5f) * float(weight);
      };
      offsets[i] = interpolate(anchor, previousAnchor) - interpolate(position, previousPosition);
    }
    const float travel = std::abs(offsets.back() - offsets.front());
    taps = unsigned(8 + 6 * smoothStep(0, 0.2f, travel));
  }

  float phase(UV seed, unsigned k) const {
    const float x = fraction((k + seed.u) * 13.517f);
    const float y = fraction(k * (seed.v * 13.517f));
    const float bias = std::fma(y, x + 22.541f, x * (y + 22.541f));
    const float noise = fraction(((x + bias) + (y + bias)) * (y + bias)) - 0.5f;
    return (float(k) / (taps - 1) + noise / taps) * 5;
  }

  float coordinate(UV seed, unsigned k) const {
    const float t = phase(seed, k);
    // The end segments extrapolate for taps outside the shutter interval.
    const int lo = std::clamp(int(t), 0, 4);
    return seed.u + offsets[lo] + (offsets[lo + 1] - offsets[lo]) * (t - lo);
  }
};

inline void horizontalMotion(const Sampler& image, const RasterGrid& grid, Pixels source,
                             Output out, RowMask rows, const Shutter& shutter, bool inverted, bool incoming = true) {
  const auto width = image.width;
  for (auto y = rows.begin; y < rows.end; ++y) {
    const auto row = 4 * y * width;
    if (rows.limit && grid.rows[y][0] <= rows.limit) continue;
    auto scan = source.subspan(row, 4 * width);
    std::vector<std::uint8_t> edge;
    if (rows.edge && y == rows.begin) {
      edge.assign(scan.begin(), scan.end());
      for (std::size_t x = 0; x < width; ++x) {
        const auto uv = grid.seed(x, y, true);
        if (!rows.covers(uv.u, uv.v, incoming)) std::fill_n(edge.data() + 4 * x, 4, 0);
      }
      scan = edge;
    }
    for (std::size_t x = 0; x < width; ++x) {
      const auto uv = grid.seed(x, y, inverted);
      Color sum{};
      for (unsigned k = 0; k < shutter.taps; ++k) {
        const float u = shutter.coordinate(uv, k);
        if (u < 0 || u > 1) continue;
        const float pixel = std::clamp(std::nearbyint(u * width * 256) / 256 - 0.5f,
                                       0.f, float(width - 1));
        const auto left = std::size_t(pixel);
        const auto right = std::min(left + 1, width - 1);
        accumulate(sum, mixColor(readColor(scan, 4 * left),
                                 readColor(scan, 4 * right), pixel - left));
      }
      for (auto& value : sum) value /= shutter.taps;
      storeColor(out, row + 4 * x, sum);
    }
  }
}

}  // namespace qcut::transitions::ae
