#pragma once
#include "ae-curtain-matte.hpp"
#include "ae-blend.hpp"

namespace qcut::transitions::ae {

class CurtainShadow {
  std::vector<float> mask_, temp_;
  std::vector<std::uint8_t> reduced_, blurred_;
  static float snap(float x) { return std::nearbyint(x * 256) / 256; }
  static float opacity(const Sampler& s, std::span<const float> mask, float x, float y) {
    if (x < 0 || y < 0 || x > s.width || y > s.height) return 0;
    x = std::clamp(snap(x) - .5f, 0.f, float(s.width - 1));
    y = std::clamp(snap(y) - .5f, 0.f, float(s.height - 1));
    const size_t i = x, j = y;
    const auto row = [&](size_t r) {
      const auto offset = r * s.width;
      return mask[offset + i] * (1 - (x - i)) +
             mask[offset + std::min(i + 1, s.width - 1)] * (x - i);
    };
    return row(j) * (1 - (y - j)) + row(std::min(j + 1, s.height - 1)) * (y - j);
  }

  void cast(const Sampler& s, Output lower, const CurtainMatte& matte) {
    const float unit = std::min(s.width, s.height) / 1080.f;
    const float scale = s.width / (s.width + 10 * unit);
    // Inverse scale and four taps bound the alpha footprint. Flat neighborhoods
    // never need the full separable blur.
    const int pad = 1 + int(std::ceil(5 * unit * std::max(s.width, s.height) / s.width));
    const int reach = pad + 1 + int(std::ceil(4 * unit));
    const float sigma = 2 * scale;
    std::array<float, 5> weights{};
    float sum = 0;
    for (int i = 0; i <= 4; ++i) {
      weights[i] = std::exp(-.5f * i * i / (sigma * sigma));
      sum += (i ? 2 : 1) * weights[i];
    }
    mask_.resize(s.width * s.height);
    temp_.resize(mask_.size());
    const auto pass = [&](auto pixel) {
      parallelRows<16384, 4096>(s, [&](size_t begin, size_t end) {
        for (size_t j = begin; j < end; ++j)
          for (size_t i = 0; i < s.width; ++i) pixel(i + .5f, j + .5f, j * s.width + i);
      });
    };
    const auto scaled = [&](float x, float extent, float factor) {
      return (x - .5f * extent) * factor + .5f * extent;
    };
    pass([&](float x, float y, size_t i) {
      const int flat = matte.uniform(int(x), int(y), pad);
      if (flat >= 0) {
        mask_[i] = flat;
        return;
      }
      x = scaled(x, s.width, 1 / scale);
      y = scaled(y, s.height, 1 / scale);
      mask_[i] = x < 0 || x > s.width || y < 0 || y > s.height
                     ? 0
                     : rgba8::sampleBytesXY(s, lower, x, y)[3];
    });
    for (int axis : {0, 1}) {
      pass([&](float x, float y, size_t i) {
        const int flat = matte.uniform(int(x), int(y), reach);
        if (flat >= 0) {
          temp_[i] = flat;
          return;
        }
        float alpha = mask_[i];
        for (int d = 1; d <= 4; ++d) {
          const float dx = axis ? 0 : d * unit, dy = axis ? d * unit : 0;
          alpha +=
              weights[d] * (opacity(s, mask_, x + dx, y + dy) + opacity(s, mask_, x - dx, y - dy));
        }
        temp_[i] = alpha / sum;
      });
      std::swap(mask_, temp_);
    }
    pass([&](float x, float y, size_t i) {
      if (lower[4 * i + 3] == 255 || matte.uniform(int(x), int(y), reach + pad) == 0) return;
      const float a = opacity(s, mask_, scaled(x, s.width, scale), scaled(y, s.height, scale));
      const Color shadow{.22929643f * a, .25904208f * a, .27450982f * a, a};
      storeColor(lower, 4 * i, normal(shadow, readColor(lower, 4 * i)));
    });
  }
  struct Tap {
    float dx, dy, weight;
    int col, row;
    float fx, fy;

    Color sample(const Sampler& s, Pixels pixels, int x, int y) const {
      const int u = x + col, v = y + row;
      if (u < 0 || v < 0 || u + 1 >= int(s.width) || v + 1 >= int(s.height))
        return s.sampleXY(pixels, x + .5f + dx, y + .5f + dy);
      const auto i = (v * s.width + u) * 4;
      const auto j = i + 4 * s.width;
      const auto a = readColor(pixels, i);
      if (fx == 0) return mixColor(a, readColor(pixels, j), fy);
      const auto top = mixColor(a, readColor(pixels, i + 4), fx);
      if (fy == 0) return top;
      return mixColor(top, mixColor(readColor(pixels, j), readColor(pixels, j + 4), fx), fy);
    }
  };
  static auto offsets(const Sampler& s, const Sampler& small) {
    // Intensity 20 at full quality gives (20*.7+2)*.78*3 = 37.44 samples
    // per side. Keep fractional spacing even though the loop stops at tap 37.
    std::array<std::array<Tap, 75>, 4> lines{};
    const float size =
        std::max(float(std::min(s.width, s.height)), .5f * std::max(s.width, s.height));
    for (int j = 0; j < 4; ++j) {
      const float angle = j * 3.14159265f / 4;
      for (int i = -37; i <= 37; ++i) {
        const float r = .02f * size * i / 37.44f;
        const float u = r * std::cos(angle) / s.width, v = r * std::sin(angle) / s.height;
        const float weight = std::exp(-.5f * 150 * 150 * (u * u + v * v));
        const float dx = snap(u * small.width), dy = snap(v * small.height);
        const int col = std::floor(dx), row = std::floor(dy);
        lines[j][i + 37] = {dx, dy, weight, col, row, dx - col, dy - row};
      }
    }
    return lines;
  }

 public:
  static Sampler dimensions(const Sampler& image) {
    // Preserve truncation of the authored floating-point scale, e.g. 180 × .7 -> 125.
    const auto scaled = [](size_t value) { return std::max<size_t>(1, size_t(.7 * value)); };
    return {scaled(image.width), scaled(image.height)};
  }
  Pixels draw(const Sampler& s, const Sampler& small, Output lower, const CurtainMatte& matte) {
    cast(s, lower, matte);
    const float sx = float(s.width) / small.width, sy = float(s.height) / small.height;
    reduced_.resize(4 * small.width * small.height);
    blurred_.resize(reduced_.size());
    parallelPass(small, reduced_, [&](float x, float y, size_t) {
      return rgba8::sampleBytesXY(s, lower, x * sx, y * sy);
    });
    // Clip empty lines after downsampling, so transparent colored pixels cannot
    // cause false negatives. Include a texel for the bilinear footprint.
    const auto lines = offsets(s, small);
    const int margin = 1 + int(std::ceil(.02f * std::max(std::min(s.width, s.height) * 1.f,
                                                         .5f * std::max(s.width, s.height))));
    std::vector<int> first(small.height), left(small.height);
    for (int y = 0; y < int(small.height); ++y) {
      for (int x = 0; x < int(small.width); ++x) {
        if (readColor(reduced_, 4 * (x + y * small.width)) != Color{}) break;
        ++first[y];
      }
    }
    for (int y = 0; y < int(small.height); ++y) {
      const int a = std::max(0, y - margin), b = std::min(int(small.height), y + margin + 1);
      left[y] = *std::min_element(first.begin() + a, first.begin() + b) - margin;
    }
    const int reach = 8 + int(std::ceil(.03f * std::max(s.width, s.height)));
    parallelPass(small, blurred_, [&](float x, float y, size_t) {
      Color mixed{};
      if (x < left[int(y)] || !matte.visible(int(x * sx), int(y * sy), reach)) return mixed;
      for (const auto& line : lines) {
        Color value{};
        float sum = 0;
        for (const auto& tap : line) {
          const float u = x + tap.dx, v = y + tap.dy;
          if (u < 0 || u > small.width || v < 0 || v > small.height) continue;
          const auto c = rgba8::texel(tap.sample(small, reduced_, int(x), int(y)));
          for (int k = 0; k < 4; ++k) value[k] += tap.weight * c[k];
          sum += tap.weight;
        }
        for (int k = 0; k < 4; ++k) mixed[k] += .25f * std::nearbyint(value[k] / sum);
      }
      return mixed;
    });
    return blurred_;
  }
};

}  // namespace qcut::transitions::ae
