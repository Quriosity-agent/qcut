#pragma once

#include "ae-blend.hpp"
#include "ae-card-projection.hpp"
#include "ae-fxaa.hpp"
#include "ae-keyframes.hpp"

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
    const Easing ease{1./3, 0, 2./3, 1};
    const float w = image_.width, h = image_.height;
    const float pull = t >= .5 ? 1 : ease.sample(2 * t);
    const float distance = 1 + retreat_.sample(pull)[1] / focal;
    const Card first{w, h, (.5f - .2f * pull) / distance, (.52f - .2f * pull) / distance};
    const Easing linear{.166666667, .166666667, .833333333, .833333333};
    const float push = t >= 1.5 ? 1 : linear.sample(std::max(0., 2 * t - 2));
    const float z = 1 + 273 * (1 - push) / focal;
    const Card last{w, h, (.35f + .65f * push) / z, (.38f + .67f * push) / z};

    // At the cut, the target still holds the finished previous frame. The new card is drawn on
    // top of it, so the outgoing edges go through FXAA a second time.
    const bool cut = t == 1;
    const double movingTime = cut ? t - 2 * step_ : t;
    const float turn = ease.sample(std::clamp((movingTime - .266667) / .733333, 0., 1.));
    const auto [center, depth] = orbit_.sample(turn);
    const float offset = (center - 540) * w / 1080;
    const float depthScale = 1 + depth / focal;
    const float spin = (25 - 50 * turn) * radians;
    const float c = std::cos(25 * radians), s = std::sin(25 * radians);
    const CardProjection plane(std::cos(spin), std::sin(spin), -180 * turn * radians,
                               0, focal * w / 1080);
    const Card moving{w, h, .15f - .50f * turn, .18f - .56f * turn};

    const bool foreground = t < 23./30;
    const auto outgoing = [&](float x, float y) {
      Color color{};
      if (t <= 1 && !foreground) color = first.paint(image_, a, color, x, y);
      if (movingTime >= 8./30 && movingTime < 1) {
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
    if (cut) {
      parallelPass(image_, composite_, [&](float x, float y, std::size_t) {
        return outgoing(x - w * .5f, y - h * .5f);
      });
      retained_.resize(composite_.size());
      fxaa(image_, composite_, retained_);
    }
    parallelPass(image_, composite_, [&](float x, float y, std::size_t index) {
      x -= w * .5f;
      y -= h * .5f;
      Color color = cut ? readColor(retained_, index) : outgoing(x, y);
      if (t >= 1) color = last.paint(image_, b, color, x, y);
      if (foreground) color = first.paint(image_, a, color, x, y);
      return color;
    });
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
