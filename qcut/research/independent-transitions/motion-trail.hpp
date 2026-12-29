#pragma once

#include "axis-motion.hpp"
#include <numbers>

namespace qcut::transitions {

#ifdef QCUT_METAL_MOTION_SWEEP
bool renderTrailMetal(const Sampler& grid, Pixels src, Output out, float t, int dx, int dy);
#endif

class MotionTrail {
  struct Recipe {
    std::string_view id;
    int dx;
    int dy;
  };
  static const Recipe* find(std::string_view id) {
    static constexpr Recipe presets[] = {
        {"spin-ccw", 1, 0}, {"spin-cw", -1, 0}, {"zoom-forward", 0, 0},
        {"sweep-up-right", -1, 1}, {"sweep-down-right", -1, -1},
        {"sweep-up-left", 1, 1}, {"sweep-down-left", 1, -1},
    };
    for (const auto& r : presets) if (r.id == id) return &r;
    return nullptr;
  }

  // Sampling paths can be folded into a set of affine maps once per frame.
  struct Transform {
    float xx, xy, yx, yy, tx, ty;
  };

  const Sampler frame_;
  const Recipe* recipe_;

  static float mirror(float coord) {
    const float d = std::abs(coord);
    return d <= 1 ? d : 1 - (d - std::floor(d));
  }

  template <std::size_t N>
  void accumulate(Pixels src, Output out, const std::array<Transform, N>& taps) const {
    for (std::size_t y = 0; y < frame_.height; ++y) {
      const float v = (y + 0.5f) / frame_.height - 0.5f;
      for (std::size_t x = 0; x < frame_.width; ++x) {
        const float u = (x + 0.5f) / frame_.width - 0.5f;
        Color sum{};
        for (const auto& m : taps) {
          const float s = mirror(m.xx * u + m.xy * v + m.tx);
          const float yCoord = m.yx * u + m.yy * v + m.ty;
          const float t = recipe_->dy ? 1 - mirror(1 - yCoord) : mirror(yCoord);
          const Color color = frame_.sample(src, s, t);
          for (unsigned c = 0; c < 3; ++c) sum[c] += color[c];
        }
        for (unsigned c = 0; c < 3; ++c) sum[c] /= N;
        sum[3] = 255;
        storeColor(out, (y * frame_.width + x) * 4, sum);
      }
    }
  }

  void spin(Pixels src, Output out, float t, float angle) const {
    const float aspect = float(frame_.width) / frame_.height;
    const float step = 0.02f * std::min(t, 1.f - t);
    std::array<Transform, 15> taps;
    for (std::size_t i = 0; i < taps.size(); ++i) {
      const float theta = recipe_->dx * angle - step * (i + 1);
      const float c = std::cos(theta), s = std::sin(theta);
      taps[i] = {c, -s / aspect, s * aspect, c, 0.5f, 0.5f};
    }
    accumulate(src, out, taps);
  }

  void diagonal(Pixels src, Output out, float t) const {
    const float displacement = 2.f * (t <= 0.5f ? t : t - 1);
    const float step = 3 * displacement / std::hypot(float(frame_.width), float(frame_.height));
    std::array<Transform, 41> taps;
    for (int i = -20; i <= 20; ++i) {
      const float d = displacement + step * i;
      taps[i + 20] = {1, 0, 0, 1, 0.5f + d * recipe_->dx, 0.5f + d * recipe_->dy};
    }
    accumulate(src, out, taps);
  }

  void zoom(Pixels src, Output out, float t) const {
    // At the cut the outgoing frame already uses the wider field of view.
    const float scale = (t < 0.5f - 1e-6f ? 1.f : 2.f) - t;
    const float step = std::min(t, 1.f - t) / 36.f;
    std::array<Transform, 21> taps;
    for (int i = -10; i <= 10; ++i) {
      const float size = scale * (1.f + step * i);
      taps[i + 10] = {size, 0, 0, size, 0.5f, 0.5f};
    }
    accumulate(src, out, taps);
  }

 public:
  static bool supports(std::string_view id) { return find(id) != nullptr; }
  MotionTrail(std::size_t w, std::size_t h, std::string_view id)
      : frame_(w, h), recipe_(find(id)) {
    if (!recipe_) throw std::invalid_argument("Unknown motion trail");
  }

  void render(Pixels a, Pixels b, Output out, double progress) const {
    frame_.validate(a, b, out, progress);
    const float p = timeProgress(progress);
    const bool zooming = recipe_->dx == 0;
    const float t = zooming ? p : p * 1.01f;
    if (t <= 0 || t >= 1) {
      const auto src = t <= 0 ? a : b;
      std::copy(src.begin(), src.end(), out.begin());
      return;
    }
    AEInputs inputs;
    inputs.prepare(a, b);
    const Pixels src = t <= 0.5f ? a : b;
#ifdef QCUT_METAL_MOTION_SWEEP
    if (renderTrailMetal(frame_, src, out, t, recipe_->dx, recipe_->dy)) return;
#endif
    if (zooming) return zoom(src, out, quinticProgress(t));
    const float s = std::min(t, 1.f - t);
    const float tail = 4.f * s * s * s;
    float eased = t <= 0.5f ? tail : 1 - tail;
    // The clockwise version exits with quadratic easing.
    if (recipe_->dy == 0 && recipe_->dx < 0 && t > 0.5f) eased = 1 - 2 * s * s;
    if (recipe_->dy) return diagonal(src, out, eased);
    spin(src, out, t, eased * 2 * std::numbers::pi_v<float>);
  }
};

}  // namespace qcut::transitions
