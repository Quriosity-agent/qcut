#pragma once

#include "ae-inputs.hpp"
#include "sampling.hpp"
#include "axis-raster.hpp"
#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <span>
#include <stdexcept>
#include <vector>

namespace qcut::transitions {

#ifdef QCUT_METAL_RADIAL
bool renderMoveLeftMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t);
#endif

using PixelBytes = std::span<const std::uint8_t>;

// Input frames are straight RGBA8 with identical dimensions and no row padding.
class MoveLeft {
 public:
  MoveLeft(std::size_t width, std::size_t height)
      : width_(width), height_(height) {
    if (!width || !height || width > 16384 || height > 16384) {
      throw std::invalid_argument("Invalid frame size");
    }
    columns_.resize(width);
  }

  void render(PixelBytes a, PixelBytes b, std::span<std::uint8_t> output,
              double progress) {
    const auto bytes = width_ * height_ * 4;
    if (a.size() != bytes || b.size() != bytes || output.size() != bytes ||
        !std::isfinite(progress) || progress < 0 || progress > 1) {
      throw std::invalid_argument("Invalid RGBA frame or progress");
    }
    if (progress == 0 || progress == 1) {
      const auto source = progress == 0 ? a : b;
      std::copy(source.begin(), source.end(), output.begin());
      return;
    }
#ifdef QCUT_METAL_RADIAL
    if (renderMoveLeftMetal(Sampler(width_, height_), a, b, output, timeProgress(progress)))
      return;
#endif
    // The Metal pass composites its own copy, so this has to wait until it has declined the frame.
    AEInputs inputs;
    inputs.prepare(a, b);
    const double t = std::min(progress, 1 - progress);
    const double eased = 16 * t * t * t * t * t;
    const double shift = width_ * (progress < 0.5 ? eased : 1 - eased);
    prepareColumns(a, b, shift);
    for (std::size_t row = 0; row < bytes; row += width_ * 4) {
      auto* dst = output.data() + row;
      for (const auto& column : columns_) {
        const auto* left = column.left + row;
        const auto* right = column.right + row;
        for (unsigned channel = 0; channel < 3; ++channel) {
          const auto value = left[channel] * (kUnit - column.weight) +
                             right[channel] * column.weight;
          *dst++ = static_cast<std::uint8_t>((value + kUnit / 2) / kUnit);
        }
        *dst++ = 255;
      }
    }
    raster_.left(a, output, shift);
  }

 private:
  static constexpr std::uint32_t kUnit = 1u << 16;
  struct Column {
    const std::uint8_t* left;
    const std::uint8_t* right;
    std::uint32_t weight;
  };

  void prepareColumns(PixelBytes a, PixelBytes b, double shift) {
    // Choose a texture by pixel center before clamping the two taps. Blending
    // across the A/B seam would introduce a line absent from the original.
    for (std::size_t x = 0; x < width_; ++x) {
      const bool incoming = x + shift + 0.5 >= width_;
      const auto* src = incoming ? b.data() : a.data();
      const double sx = std::clamp(x + shift - (incoming ? width_ : 0),
                                   0.0, static_cast<double>(width_ - 1));
      const auto i = static_cast<std::size_t>(sx);
      columns_[x] = {src + 4 * i, src + 4 * std::min(i + 1, width_ - 1),
                     static_cast<std::uint32_t>(std::lround((sx - i) * kUnit))};
    }
  }

  std::size_t width_;
  std::size_t height_;
  std::vector<Column> columns_;
  HorizontalRaster raster_{width_, height_};
};

}  // namespace qcut::transitions
