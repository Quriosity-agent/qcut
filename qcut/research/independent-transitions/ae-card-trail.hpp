#pragma once
#include "ae-keyframes.hpp"
#include <numbers>
#include "ae-card-projection.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "ae-card-trail-noise.hpp"
#ifdef QCUT_METAL_AE_WINDOW
#include "ae-window-projection.hpp"
#endif
namespace qcut::transitions {
class CardTrail {
  using Buffer = std::vector<std::uint8_t>;
  Sampler image_;
  Buffer plate_, tail_;
  AEInputs inputs_;
  CardTrailNoise noise_;
  static constexpr ae::Easing linear{.166666667, .166666667, .833333333, .833333333};
  struct Pose {
    int leg;
    float yaw, scale, trail, radius;
    ae::UV shift{};
    explicit Pose(double time) {
      constexpr double times[] = {0, .2, .4, .6, .8, 1., 1.16, 1.32, 1.44, 1.56, 1.68, 1.8, 2.};
      leg = int(std::upper_bound(std::begin(times), std::end(times), time) - times) - 1;
      const double t = linear.sample((time - times[leg]) / (times[leg + 1] - times[leg]));
      const double phase = leg % 2 ? t : 1 - t;
      if (leg == 0 || leg == 11) {
        yaw = 0;
        scale = float(35 + 65 * phase) / 100;
        trail = float(30 + 70 * phase) / 100;
        radius = 50 * (1 - phase);
      } else {
        const int turn = leg / 4;
        const float degrees = turn * 180 + 90 * (leg % 2 ? t : t - 1);
        yaw = degrees * (std::numbers::pi / 180);
        scale = float(35 - 5 * phase) / 100;
        trail = float(30 * (1 - phase)) / 100;
        radius = 50;
      }
      // The parent shakes at 25 Hz, then skips ahead to the last three offsets.
      constexpr ae::UV jitter[] = {{},     {-2, 5}, {2, 3},  {3, 6}, {0, 5}, {-2, 6}, {0, 3},
                                   {3, 3}, {0, 0},  {-1, 2}, {3, 0}, {3, 0}, {0, 5}};
      auto knot = [&](int index) {
        if (index == 0 || index == 40) return ae::UV{};
        if (index > 36) return jitter[index - 28];
        return jitter[(index - 1) % 12 + 1];
      };
      if (time >= .2 && time < 1.8) {
        const int n = std::clamp(int((time - .2) * 25), 0, 39);
        const auto a = knot(n), b = knot(n + 1);
        const double f = linear.sample((time - .2) * 25 - n);
        shift = {float(a.u + f * (b.u - a.u)) / 512, float(a.v + f * (b.v - a.v)) / 512};
      }
    }
  };

#ifdef QCUT_METAL_AE_WINDOW
  ae::PanelRenderer renderer_;

  bool project(const Pose& pose, Output out) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
    // Keep the parent anchor and the yaw matrix in float. Fusing the
    // quaternion product flips isolated diagonal hits during the turn.
    const double ratio = double(image_.width) / image_.height;
    const double distance = ratio / .36;
    const float fovy = 2 * std::atan(1 / distance) * (180 / std::numbers::pi);
    const float focal = 1 / std::tan(fovy / 360 * std::numbers::pi_v<float>);
    const float x = float((1 - 2. * pose.shift.u) * ratio) - float(ratio);
    const float y = float(2. * pose.shift.v - 1) + 1;
    ae::ScreenPanel tail;
    tail.overlay = 1;
    tail.projection = ae::inversePanelProjection(focal, ratio);
    tail.view = {pose.trail * float(ratio), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0,
                 x, y - 1, -float(distance), 1};
    auto card = tail;
    card.second = 1;
    const float half = pose.leg == 11 ? std::numbers::pi_v<float> : pose.yaw * .5f;
    const float s = std::sin(half), c = std::cos(half);
    card.view[0] = (1 - 2 * s * s) * pose.scale * float(ratio);
    card.view[2] = (2 * s * c) * pose.scale * float(ratio);
    card.view[5] = pose.scale;
    card.view[13] = y;
    std::array layers{tail, card};
    return renderer_.renderScreens(image_, tail_, plate_, out, layers);
  }
#endif

 public:
  CardTrail(std::size_t w, std::size_t h) : image_(w, h), plate_(w * h * 4), tail_(w * h * 4) {}
  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double t = timeProgress(progress) * 1.96;
    const Pose pose(t);
    // Six visible windows alternate inputs on the edge-on frame of each turn.
    const auto src = (pose.leg / 2) % 2 == 0 ? a : b;
    const float w = image_.width, h = image_.height;
    const float radius = pose.radius * std::min(w, h) / 512;
    const float feather = .1f + 5 * std::min(w, h) / 512;
    ae::parallelPass(image_, plate_, [&](float x, float y, std::size_t i) {
      float dx = std::abs(x - w * .5f) - w * .5f + radius,
            dy = std::abs(y - h * .5f) - h * .5f + radius;
      const float inside = radius - (std::hypot(std::max(0.f, dx), std::max(0.f, dy)) +
                                     std::min(0.f, std::max(dx, dy)));
      auto c = readColor(src, i);
      for (auto& value : c) value *= smoothStep(-feather, 0, inside);
      return c;
    });
    noise_.draw(image_, tail_, t);
#ifdef QCUT_METAL_AE_WINDOW
    if (project(pose, out)) return;
#endif
    const ae::CardProjection camera(1, 0, pose.yaw, 0, w / .72f);
    // Rotated quads widen as in renderWindow: after the model transform, before the camera.
    const float padding = h * 1e-5f / 20;
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t) {
      auto bg = Color{};
      const float u = x / w - .5f + pose.shift.u, v = y / h - .5f + pose.shift.v;
      if (std::abs(u) < pose.trail * .5f && v >= 0 && v <= 1) {
        bg = rgba8::sampleXY(image_, tail_, (u / pose.trail + .5f) * w, v * h);
        for (auto& channel : bg) channel = rgba8::toByte(channel);
      }
      float px, py;
      x -= w * .5f;
      y -= h * .5f;
      const float dx = x + pose.shift.u * w, dy = y + pose.shift.v * h;
      if (!camera.intersect(x, y, dx, dy, px, py)) return bg;
      const auto card = [&] {
        return ae::UV{.5f + px / (w * pose.scale), .5f + py / (h * pose.scale)};
      };
      auto uv = card();
      if (pose.yaw != 0) {
        // The offset grows from the fixed vertex opposite the diagonal. Move the plane by it.
        const float anchor = uv.u <= uv.v ? -4.5f : 5.5f;
        if (!camera.intersect(x, y, dx - padding * (uv.u - anchor),
                              dy - padding * (uv.v + anchor - 1), px, py)) return bg;
        uv = card();
        // A back-facing card can expose the background between its two expanded triangles.
        if ((anchor < 0) != (uv.u <= uv.v)) return bg;
      }
      return uv.inside() ? ae::normal(bg, ae::texture(image_, plate_, uv)) : bg;
    });
  }
};
}  // namespace qcut::transitions
