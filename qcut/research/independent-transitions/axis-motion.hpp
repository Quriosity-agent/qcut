#pragma once

#include "ae-inputs.hpp"
#include "axis-raster.hpp"
#include "sampling.hpp"
#include <vector>

namespace qcut::transitions {

#ifdef QCUT_METAL_RADIAL
bool renderMoveRightMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t);
#endif

#ifdef QCUT_METAL_MOTION_SWEEP
bool renderVerticalMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t, int dy);
bool renderSweepMetal(const Sampler& grid, Pixels src, Output out, float t, int dx, int dy);
// Bottom-up coordinate of every row, exactly as renderVerticalMetal interpolates it.
bool metalPushRows(std::span<float> rows, std::size_t width);
#endif

inline float quinticProgress(float t) {
  const float s = std::min(t, 1.f - t);
  const float tail = 16.f * s * s * s * s * s;
  return t < 0.5f ? tail : 1.f - tail;
}

class AxisMotion {
  enum class Style { push, wipe, sweep };
  struct Recipe {
    std::string_view id;
    Style style;
    bool horizontal;
    int offset;
  };
  static constexpr Recipe recipes[] = {
      {"move-up", Style::push, false, 1}, {"move-down", Style::push, false, -1},
      {"move-right", Style::push, true, -1},
      {"wipe-up", Style::wipe, false, 1}, {"wipe-down", Style::wipe, false, -1},
      {"wipe-left", Style::wipe, true, 1}, {"wipe-right", Style::wipe, true, -1},
      {"sweep-up", Style::sweep, false, 1}, {"sweep-down", Style::sweep, false, -1},
      {"sweep-left", Style::sweep, true, 1}, {"sweep-right", Style::sweep, true, -1},
  };

  static const Recipe* find(std::string_view id) {
    for (const auto& r : recipes) if (r.id == id) return &r;
    return nullptr;
  }

  const Sampler frame_;
  const Recipe* recipe_;
  const Sampler half_;
  std::vector<std::uint8_t> intermediate_;
  std::vector<std::uint8_t> blurred_;
  HorizontalRaster raster_{frame_.width, frame_.height};
  std::vector<float> rows_, lowest_, highest_;

  // The GPU interpolates the bottom-up coordinate of a row from the reciprocal of the viewport's area
  // and starts again every 32 rows. The bit counts are the precision of its reciprocal, products and
  // sums. Which way it rounds each of them is unknown, so every step goes to the neighbour that makes
  // the coordinate lowest or highest. The GPU's own value lies between the two.
  std::vector<float> rowBound(bool lowest) const {
    const auto toward = [](double value, int bits, bool up) {
      int exponent;
      const double digits = std::ldexp(std::frexp(value, &exponent), bits);
      return std::ldexp(up ? std::ceil(digits) : std::floor(digits), exponent - bits);
    };
    const double slope = toward(1. / (frame_.width * frame_.height), 25, lowest) * frame_.width;
    const float step = toward(slope, 27, lowest);
    std::vector<float> rows(frame_.height);
    for (std::size_t y = 0; y < rows.size(); ++y) {
      const std::size_t start = y / 32 * 32;
      const float origin = toward(1 - toward(start * slope, 27, lowest), 28, !lowest);
      rows[y] = toward(origin - (y - start + .5) * step, 24, false);  // cut off to a float
    }
    return rows;
  }

  // A row centered on the seam of a vertical push goes to either image, because interpolation rounds
  // it differently in every viewport. When Metal declines a frame, decide it like the motion shader,
  // from measured coordinates. Without them both bounds have to agree on the row. If they do not, the
  // seam stays where the CPU path puts it.
  float verticalSeam(float t, float seam) {
#ifdef QCUT_METAL_MOTION_SWEEP
    if (rows_.empty()) {
      rows_.resize(frame_.height);
      if (!metalPushRows(rows_, frame_.width)) rows_.clear();
    }
#endif
    if (rows_.empty() && lowest_.empty()) {
      lowest_ = rowBound(true);
      highest_ = rowBound(false);
    }
    const float s = std::min(t, 1.f - t), square = s * s;
    const float quartic = 16.f * square * square;
    const float eased = t < 0.5f ? quartic * s : std::fma(-quartic, s, 1.f);
    const float cut = recipe_->offset > 0 ? eased : 1.f - eased;
    const auto rowsAbove = [&](const std::vector<float>& rows) {
      const auto below = std::find_if(rows.begin(), rows.end(), [&](float v) { return v < cut; });
      return below - rows.begin();
    };
    const auto above = rowsAbove(rows_.empty() ? lowest_ : rows_);
    if (above != rowsAbove(rows_.empty() ? highest_ : rows_)) return seam;
    return float(above) / frame_.height;
  }

  void slide(Pixels a, Pixels b, Output output, float progress) {
    const bool horizontal = recipe_->horizontal;
    const bool wipe = recipe_->style == Style::wipe;
#ifdef QCUT_METAL_RADIAL
    if (horizontal && !wipe && renderMoveRightMetal(frame_, a, b, output, progress)) return;
#endif
    // The Metal pass composites its own copy, so this has to wait until it has declined the frame.
    PushInputs inputs;
    if (horizontal && !wipe) inputs.prepare(a, b);
    const float p = wipe ? progress : quinticProgress(progress);
    float seam = recipe_->offset > 0 ? 1.f - p : p;
    if (!horizontal && !wipe) seam = verticalSeam(progress, seam);
    for (std::size_t y = 0; y < frame_.height; ++y) {
      const float v = (y + 0.5f) / frame_.height;
      for (std::size_t x = 0; x < frame_.width; ++x) {
        const float u = (x + 0.5f) / frame_.width;
        const float axis = horizontal ? u : v;
        // A pixel centered on a horizontal wipe boundary stays on the
        // lower-coordinate side. The vertical raster has the opposite tie.
        const bool lower = wipe && horizontal ? axis <= seam : axis < seam;
        const bool incoming = recipe_->offset > 0 ? !lower : lower;
        const Pixels src = incoming ? b : a;
        const auto offset = 4 * (y * frame_.width + x);
        if (wipe) {
          std::copy_n(src.data() + offset, 3, output.data() + offset);
          output[offset + 3] = 255;
          continue;
        }
        const float shift = recipe_->offset * (p - (incoming ? 1.f : 0.f));
        Color c = frame_.sample(src, horizontal ? u + shift : u, horizontal ? v : v + shift);
        if (horizontal) c[3] = 255;
        storeColor(output, offset, c);
      }
    }
    if (horizontal && !wipe) raster_.right(a, b, output, seam);
  }

  template <typename Fn>
  static void raster(const Sampler& target, Output out, Fn sample) {
    for (std::size_t y = 0; y < target.height; ++y) {
      const float v = (y + 0.5f) / target.height;
      for (std::size_t x = 0; x < target.width; ++x) {
        const float u = (x + 0.5f) / target.width;
        storeColor(out, (y * target.width + x) * 4, sample(u, v));
      }
    }
  }

  void sweep(Pixels a, Pixels b, Output out, float p) {
    const bool horizontal = recipe_->horizontal;
    const bool incoming = p > 0.5f;
    const float shift = recipe_->offset * (2.f * p - (incoming ? 1.f : 0.f));
    // Both intermediate textures are half-size RGBA8. Filtering the source at
    // full resolution changes the image even when there is very little motion.
    const Pixels src = incoming ? b : a;
    // Horizontal sweeps additionally sample a downscaled source before motion.
    if (horizontal) {
      raster(half_, blurred_, [&](float u, float v) { return frame_.sample(src, u, v); });
    }
    raster(half_, intermediate_, [&](float u, float v) {
      const float d = std::abs((horizontal ? u : v) + shift);
      const float mapped = incoming ? std::abs(1.f - d) : 1.f - std::abs(1.f - d);
      return horizontal ? half_.sample(blurred_, mapped, v) : frame_.sample(src, u, mapped);
    });
    const float interval = 1.5625f * 2.f * std::min(p, 1.f - p) /
                           (horizontal ? frame_.width : frame_.height);
    std::array<float, 31> weights;
    float total = 0;
    for (int k = 0; k < 31; ++k) {
      weights[k] = std::exp(-std::abs(k - 15) / 800.f);
      total += weights[k];
    }
    raster(half_, blurred_, [&](float u, float v) {
      Color c{};
      for (int k = 0; k < 31; ++k) {
        const float delta = (k - 15) * interval;
        const auto sample = half_.sample(intermediate_, horizontal ? u + delta : u,
                                        horizontal ? v : v + delta);
        for (unsigned ch = 0; ch < 4; ++ch) c[ch] += weights[k] * sample[ch];
      }
      for (unsigned ch = 0; ch < 4; ++ch) c[ch] /= total;
      if (!horizontal || recipe_->offset > 0) c[3] = 255;
      return c;
    });
    raster(frame_, out, [&](float u, float v) { return half_.sample(blurred_, u, v); });
  }

 public:
  static bool supports(std::string_view id) { return find(id) != nullptr; }

  AxisMotion(std::size_t w, std::size_t h, std::string_view id)
      : frame_(w, h), recipe_(find(id)),
        half_(std::max<std::size_t>(1, w / 2), std::max<std::size_t>(1, h / 2)) {
    if (!recipe_) throw std::invalid_argument("Unknown axis transition");
    if (recipe_->style == Style::sweep) {
      intermediate_.resize(half_.width * half_.height * 4);
      blurred_.resize(intermediate_.size());
    }
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    frame_.validate(a, b, out, progress);
    if (progress == 0 || progress == 1) {
      const auto source = progress == 0 ? a : b;
      std::copy(source.begin(), source.end(), out.begin());
      return;
    }
    const float t = timeProgress(progress);
    const bool sweepStyle = recipe_->style == Style::sweep;
    const bool verticalSlide = recipe_->style == Style::push && !recipe_->horizontal;
    AEInputs inputs;
    if (sweepStyle || verticalSlide) inputs.prepare(a, b);
#ifdef QCUT_METAL_MOTION_SWEEP
    if (verticalSlide && renderVerticalMetal(frame_, a, b, out, t, recipe_->offset)) return;
    if (sweepStyle) {
      const int dx = recipe_->horizontal ? recipe_->offset : 0;
      const int dy = recipe_->horizontal ? 0 : recipe_->offset;
      if (renderSweepMetal(frame_, t > .5f ? b : a, out, t, dx, dy)) return;
    }
#endif
    if (sweepStyle) {
      sweep(a, b, out, quinticProgress(t));
    } else {
      slide(a, b, out, t);
    }
  }
};

}  // namespace qcut::transitions
