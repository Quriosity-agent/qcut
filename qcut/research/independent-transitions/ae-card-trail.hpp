#pragma once
#include "ae-keyframes.hpp"
#include "ae-card-projection.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "ae-card-trail-noise.hpp"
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
      const float t = linear.sample((time - times[leg]) / (times[leg + 1] - times[leg]));
      const float phase = leg % 2 ? t : 1 - t;
      if (leg == 0 || leg == 11) {
        yaw = 0;
        scale = .35f + .65f * phase;
        trail = .3f + .7f * phase;
        radius = 50 * (1 - phase);
      } else {
        const int turn = leg / 4;
        yaw = (turn * 180 + 90 * (leg % 2 ? t : t - 1)) * ae::radians;
        scale = .35f - .05f * phase;
        trail = .30f * (1 - phase);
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
        const float f = linear.sample((time - .2) * 25 - n);
        shift = {(a.u + f * (b.u - a.u)) / 512, (a.v + f * (b.v - a.v)) / 512};
      }
    }
  };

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
    const ae::CardProjection camera(1, 0, pose.yaw, 0, w / .72f);
    // Rotated quads widen as in renderWindow: after the model transform, before the camera.
    const float padding = h * 1e-5f / 20;
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t) {
      auto bg = Color{};
      const float u = x / w - .5f + pose.shift.u, v = y / h - .5f + pose.shift.v;
      if (std::abs(u) < pose.trail * .5f && v >= 0 && v <= 1)
        bg = ae::quantize(ae::texture(image_, tail_, {u / pose.trail + .5f, v}));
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
        camera.intersect(x, y, dx - padding * (uv.u - anchor), dy - padding * (uv.v + anchor - 1),
                         px, py);
        uv = card();
      }
      return uv.inside() ? ae::normal(bg, ae::texture(image_, plate_, uv)) : bg;
    });
  }
};
}  // namespace qcut::transitions
