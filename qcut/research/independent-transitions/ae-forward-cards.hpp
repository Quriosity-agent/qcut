#pragma once

#include "ae-blend.hpp"
#include "ae-card-projection.hpp"
#include "ae-fxaa.hpp"
#include "ae-keyframes.hpp"
#ifdef QCUT_METAL_AE_WINDOW
#include "ae-panel-rotation.hpp"
#include "ae-window-projection.hpp"
#endif

namespace qcut::transitions::ae {

class ForwardCards {
  Sampler image_;
  AEInputs inputs_;
  double step_;
  const MotionPath<2> retreat_{{0, -2667}, {0, -2667}, {0, 540}, {0, 540}};
  std::vector<std::uint8_t> composite_, retained_;
  const MotionPath<2> orbit_{{540, 1000}, {-5.596985, 994.71079},
                             {-6.090637, 277.04213}, {540, 273}};
  static constexpr float focal = 5333.33333f;

  struct Card {
    float width, height, scale, border;

    Color paint(const Sampler& image, Pixels src, Color base, float x, float y) const {
      const auto uv = [&](float factor) {
        UV point{.5f + x / (width * factor), .5f + y / (height * factor)};
        undoLocalPadding(point.u, point.v);
        return point;
      };
      if (border != 0 && uv(border).inside()) {
        const float alpha = texture(image, src, uv(border))[3];
        base = quantize(normal(base, {alpha, alpha, alpha, alpha}));
      }
      if (scale == 0 || !uv(scale).inside()) return base;
      return quantize(normal(base, samplePlate(image, src, uv(scale))));
    }
  };

  struct Flight {
    bool cut, foreground, moving;
    double pull, push, turn, depth;
    Point<2> orbit;
  };

  Flight flight(double t) const {
    constexpr Easing ease{1./3, 0, 2./3, 1};
    constexpr Easing linear{.166666667, .166666667, .833333333, .833333333};
    const double pull = t >= .5 ? 1 : ease.sample(2 * t);
    const double push = t >= 1.5 ? 1 : linear.sample(std::max(0., 2 * t - 2));
    // At the cut the new card lands on the finished previous frame.
    const double previous = t == 1 ? t - 2 * step_ : t;
    const double turn = ease.sample(std::clamp((previous - .266667) / .733333, 0., 1.));
    return {t == 1, t < 23./30, previous >= 8./30 && previous < 1,
            pull, push, turn, retreat_.sample(pull)[1], orbit_.sample(turn)};
  }

#ifdef QCUT_METAL_AE_WINDOW
  PanelRenderer renderer_;

  bool project(Pixels a, Pixels b, double t, const Flight& state) {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
    using Q = panel::Rotation3D::Quaternion;
    const double ratio = double(image_.width) / image_.height;
    const double distance = ratio / .10125;
    const float fovy = 2 * std::atan(1 / distance) * (180 / std::numbers::pi);
    const float focalY = 1 / std::tan(fovy / 360 * std::numbers::pi_v<float>);
    const auto projection = inversePanelProjection(focalY, ratio);
    std::array<ScreenPanel, 4> layers;
    std::size_t count = 0;
    const auto add = [&](bool second, double x, double z, double yaw, double roll,
                         double edge, double photo) {
      auto q = Q::axis({0, 0, 1}, -180);
      if (second) {
        const auto base = Q::axis({1, 0, 0}, 180) * Q::axis({0, 0, 1}, -335);
        const auto axes = base.rotation();
        q = Q::axis(axes.y, -float(yaw)) * Q::axis(axes.z, -float(roll)) * base;
      }
      const auto axes = q.rotation();
      const float cx = (double(float(x)) / 1080 - .5) * 2 * ratio;
      const float cz = -float(distance) - float(2. * float(z) * ratio / 1080);
      for (bool border : {true, false}) {
        const float scale = float(border ? edge : photo) / 100;
        const auto right = axes.x * scale * float(ratio);
        const auto up = axes.y * scale;
        const auto depth = axes.z * scale;
        auto& layer = layers[count++];
        layer.second = second;
        layer.white = border;
        layer.overlay = layer.localPadding = 1;
        layer.projection = projection;
        layer.view = {right.x, right.y, right.z, 0, up.x, up.y, up.z, 0,
                      depth.x, depth.y, depth.z, 0, cx, 0, cz, 1};
      }
    };
    const auto draw = [&] {
      return renderer_.renderScreens(image_, a, b, composite_, {layers.data(), count});
    };
    const auto first = [&] {
      add(false, 540, state.depth, 0, 0, -52 + 20 * state.pull, -50 + 20 * state.pull);
    };
    if (t <= 1) {
      if (!state.foreground) first();
      if (state.moving) {
        add(true, state.orbit[0], state.orbit[1], 180 * state.turn, 25 - 50 * state.turn,
            18 - 56 * state.turn, 15 - 50 * state.turn);
      }
      if (state.foreground) first();
      if (!draw()) return false;
      if (!state.cut) return true;
      retained_.resize(composite_.size());
      fxaa(image_, composite_, retained_);
      count = 0;
    }
    add(true, 540, 273 * (1 - state.push), 180, -25, -38 - 67 * state.push, -35 - 65 * state.push);
    if (!draw()) return false;
    if (state.cut) {
      parallelPass(image_, composite_, [&](float, float, std::size_t i) {
        return normal(readColor(retained_, i), readColor(composite_, i));
      });
    }
    return true;
  }
#endif

  void software(Pixels a, Pixels b, double t, const Flight& state) {
    const float w = image_.width, h = image_.height;
    const float pull = state.pull, push = state.push, turn = state.turn;
    const float distance = 1 + state.depth / focal;
    const Card first{w, h, (.5f - .2f * pull) / distance, (.52f - .2f * pull) / distance};
    const float z = 1 + 273 * (1 - push) / focal;
    const Card last{w, h, (.35f + .65f * push) / z, (.38f + .67f * push) / z};
    const auto [center, depth] = state.orbit;
    const float offset = (center - 540) * w / 1080;
    const float depthScale = 1 + depth / focal;
    const float spin = (25 - 50 * turn) * radians;
    const float c = std::cos(25 * radians), s = std::sin(25 * radians);
    const CardProjection plane(std::cos(spin), std::sin(spin), -180 * turn * radians,
                               0, focal * w / 1080);
    const Card moving{w, h, .15f - .50f * turn, .18f - .56f * turn};
    const auto outgoing = [&](float x, float y) {
      Color color{};
      if (t <= 1 && !state.foreground) color = first.paint(image_, a, color, x, y);
      if (state.moving) {
        // The parent faces away from the camera. Undo its roll and Y reflection
        // on both the view ray and the translated intersection point.
        const float u = c * x + s * y, v = s * x - c * y;
        float px, py;
        if (plane.intersect(u, v, u * depthScale - c * offset,
                            v * depthScale - s * offset, px, py))
          color = moving.paint(image_, b, color, px, py);
      }
      return color;
    };
    if (state.cut) {
      parallelPass(image_, composite_, [&](float x, float y, std::size_t) {
        return outgoing(x - w * .5f, y - h * .5f);
      });
      retained_.resize(composite_.size());
      fxaa(image_, composite_, retained_);
    }
    parallelPass(image_, composite_, [&](float x, float y, std::size_t index) {
      x -= w * .5f;
      y -= h * .5f;
      Color color = state.cut ? readColor(retained_, index) : outgoing(x, y);
      if (t >= 1) color = last.paint(image_, b, color, x, y);
      if (state.foreground) color = first.paint(image_, a, color, x, y);
      return color;
    });
  }

 public:
  ForwardCards(std::size_t width, std::size_t height, double step)
      : image_(width, height), step_(step), composite_(width * height * 4) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (copyEndpoint(image_, a, b, out, progress)) return;
    const bool opaque = inputs_.prepare(a, b);
    const double t = 2 * std::round(progress * 1e6) / 1e6;
    if (t >= 1.5 && opaque) {
      std::copy(b.begin(), b.end(), out.begin());
      return;
    }
    const auto state = flight(t);
#ifdef QCUT_METAL_AE_WINDOW
    if (!opaque || !project(a, b, t, state))
#endif
      software(a, b, t, state);
    const float opacity = std::clamp(float(std::min(2 * t, 3 - 2 * t)), 0.f, 1.f);
    if (opacity == 0) {
      std::copy(composite_.begin(), composite_.end(), out.begin());
      return;
    }
    fxaa(image_, composite_, out);
    // FXAA is an adjustment layer, so its opacity interpolates straight RGB, not premultiplied.
    if (opacity < 1) {
      parallelPass(image_, out, [&](float, float, std::size_t index) {
        return composite(readColor(composite_, index), readColor(out, index), opacity,
                         BlendMode::Interpolate);
      });
    }
  }
};

}  // namespace qcut::transitions::ae
