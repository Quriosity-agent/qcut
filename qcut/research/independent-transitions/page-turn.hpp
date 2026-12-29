#pragma once

#include "ae-inputs.hpp"
#include "noise-sine.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <numbers>
#include <span>
#include <stdexcept>
#include <vector>

namespace qcut::transitions {

#ifdef QCUT_METAL_PAGE
bool metalPageTurn(const Sampler& image, Pixels a, Pixels b, Output out,
                   float travel, float frontBoundary);
#endif

class PageTurn {
  using Pixels = std::span<const std::uint8_t>;
  using Color = std::array<float, 4>;
  static constexpr float kRadius = 0.5f / std::numbers::pi_v<float>;
  // The fold runs ten degrees off the vertical in normalized image space.
  static constexpr float kSin = 0.17364817767f;
  static constexpr float kCos = 0.98480775301f;

  struct UV {
    float x;
    float y;

    bool inside() const { return x >= 0 && x <= 1 && y >= 0 && y <= 1; }

    float border() const {
      const float dx = 0.5f - std::abs(x - 0.5f);
      const float dy = 0.5f - std::abs(y - 0.5f);
      if (dx < 0 && dy < 0) return std::sqrt(dx * dx + dy * dy);
      return std::min(std::abs(dx), std::abs(dy));
    }
  };

  struct Cylinder {
    float axial;
    float depth;
    float travel;
    bool front;

    UV project(float arc) const {
      return {0.985f - kSin * axial - kCos * arc,
              0.985f + kCos * axial - kSin * arc};
    }
  };

  std::size_t width_;
  std::size_t height_;
  std::vector<float> columns_, rows_;

  static Color read(Pixels image, std::size_t i) {
    return {float(image[i]), float(image[i + 1]), float(image[i + 2]), float(image[i + 3])};
  }

  static Color blend(Color base, Color layer, float alpha) {
    for (unsigned i = 0; i < 4; ++i) base[i] += (layer[i] - base[i]) * alpha;
    return base;
  }

  static Color dim(Color value, float shade) {
    for (unsigned i = 0; i < 3; ++i) value[i] -= 255.f * shade;
    return value;
  }

  static float cube(float v) { return v * v * v; }

  static float penumbra(UV uv, float depth) {
    const float x = uv.x - 0.5f, y = uv.y - 0.5f;
    return (0.5f - std::sqrt(x * x + y * y) / 1.42f) * cube(-depth);
  }

  // The feather width is a fraction of the unit page, independent of resolution.
  static float feather(float gap) { return cube(std::max(0.f, 1.f - gap * 256.f)); }

  Color sample(Pixels image, UV uv) const {
    const float x = std::clamp(uv.x * width_ - 0.5f, 0.f, float(width_ - 1));
    const float y = std::clamp(uv.y * height_ - 0.5f, 0.f, float(height_ - 1));
    const auto col = static_cast<std::size_t>(x);
    const auto row = static_cast<std::size_t>(y);
    const auto right = std::min(col + 1, width_ - 1);
    auto scan = [&](std::size_t v) {
      return blend(read(image, (v * width_ + col) * 4),
                   read(image, (v * width_ + right) * 4), x - col);
    };
    return blend(scan(row), scan(std::min(row + 1, height_ - 1)), y - row);
  }

  static Color revealed(Cylinder fold, Color b) {
    const float reflected = -2 - fold.depth;
    const UV uv = fold.project(fold.travel - std::acos(-reflected) * kRadius);
    b[3] = 255;
    return uv.inside() ? dim(b, penumbra(uv, reflected)) : b;
  }

  Color folded(Cylinder fold, Pixels source, Color a, Color b) const {
    // Both sides of the cylinder have the same projected depth.
    const float arc = std::acos(-fold.depth) * kRadius;
    auto surface = [&]() {
      if (fold.depth > 0) return a;
      const UV uv = fold.project(fold.travel + arc);
      if (!uv.inside()) return b;
      return blend(sample(source, uv), {}, feather(uv.border()));
    };
    if (fold.front) return surface();

    const UV uv = fold.project(fold.travel - arc);
    const float gap = uv.border();
    auto through = [&]() {
      return dim(surface(), fold.travel * std::max(0.f, 1.f / 3 - 10.f * gap));
    };
    if (!uv.inside()) return through();

    Color paper = sample(source, uv);
    const float tone = (paper[0] + paper[1] + paper[2]) / 15.f +
                       102.f * (1.f + std::pow(1.f - std::abs(fold.depth), 0.2f));
    paper = {tone, tone, tone, paper[3]};
    const float rim = feather((1.f - std::abs(fold.depth)) * kRadius);
    if (rim > 0) {
      const Color under = fold.depth < 0
          ? Color{0, 0, 0, 255.f * penumbra(uv, fold.depth)} : a;
      paper = blend(paper, under, rim);
    }
    const float edge = feather(gap);
    return edge > 0 ? blend(paper, through(), edge) : paper;
  }

 public:
  PageTurn(std::size_t width, std::size_t height) : width_(width), height_(height) {
    if (!width || !height || width > 16384 || height > 16384) {
      throw std::invalid_argument("Invalid frame size");
    }
#ifdef QCUT_METAL_SINE
    // A one-ULP change in a projected UV can replace the feathered rim with the background.
    columns_.resize(width);
    rows_.resize(height);
    if (!metalTextureRows(columns_, height) || !metalTextureRows(rows_, width)) {
      columns_.clear();
      rows_.clear();
    }
#endif
  }

  void render(Pixels a, Pixels b, std::span<std::uint8_t> output, double progress) const {
    const auto bytes = width_ * height_ * 4;
    if (a.size() != bytes || b.size() != bytes || output.size() != bytes ||
        !std::isfinite(progress) || progress < 0 || progress > 1) {
      throw std::invalid_argument("Invalid RGBA frame or progress");
    }
    if (progress == 0 || progress == 1) {
      auto image = progress == 0 ? a : b;
      std::copy(image.begin(), image.end(), output.begin());
      return;
    }
    AEInputs inputs;
    inputs.prepare(a, b);
    // Swing maps each normalized sample onto a one-second microsecond clock.
    const double tick = std::round(progress * 1'000'000) / 1'000'000;
    const float travel = std::fma(1.66f, float(tick), -0.16f);
    // Solve the visible-front boundary analytically before rounding the per-pixel
    // inverse projection. The subtraction of nearly equal arcs can flip the side.
    const double phase = 1.66 * tick - 0.16;
    constexpr double tau = 2.0 * std::numbers::pi;
    const double arcOffset = std::cos(tau * phase) / tau;
#ifdef QCUT_METAL_PAGE
    // Preserve the strict comparison against the double boundary on a float raster.
    float threshold = static_cast<float>(phase - arcOffset);
    if (threshold > phase - arcOffset)
      threshold = std::nextafter(threshold, -std::numeric_limits<float>::infinity());
    if (metalPageTurn({width_, height_}, a, b, output, travel, threshold)) return;
#endif
    const double boundary = 0.89 - phase + arcOffset;
    const bool raster = !columns_.empty();
    const float sx = 1.f / width_, sy = 1.f / height_;
    for (std::size_t y = 0; y < height_; ++y) {
      const float row = y * sy;
      const float v = raster ? rows_[y] : row + sy * 0.5f;
      const double cutoff = (boundary - kSin * ((y + 0.5) / height_)) * width_ / kCos;
      for (std::size_t x = 0; x < width_; ++x) {
        const float column = x * sx;
        const float u = raster ? columns_[x] : column + sx * 0.5f;
        const auto i = (y * width_ + x) * 4;
        const float rotated = raster
            ? std::fma(-kCos, u, std::fma(-kSin, v, 0.89f))
            : static_cast<float>(0.89 - double(kCos) * u - double(kSin) * v);
        const float depth = (rotated - travel) / kRadius;
        if (depth > 1 || depth <= -2) {
          const auto image = depth > 1 ? a : b;
          std::copy_n(image.data() + i, 4, output.data() + i);
          if (depth <= -2) output[i + 3] = 255;
          continue;
        }
        const bool beforeFold = raster ? rotated > phase - arcOffset : x + 0.5 < cutoff;
        const bool front = phase < 0 || (phase < 0.5 && beforeFold);
        const float axial = raster
            ? std::fma(kCos, v, std::fma(-kSin, u, -0.801f))
            : kCos * v - kSin * u - 0.801f;
        const Cylinder fold{axial, depth, travel, front};
        const Color color = depth < -1
            ? revealed(fold, read(b, i))
            : folded(fold, a, read(a, i), read(b, i));
        for (unsigned c = 0; c < 4; ++c) {
          output[i + c] = static_cast<std::uint8_t>(
              std::clamp(color[c], 0.f, 255.f) + 0.5f);
        }
      }
    }
  }
};

}  // namespace qcut::transitions
