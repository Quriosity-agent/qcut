#pragma once

#include "ae-brightness.hpp"
#include "ae-keyframes.hpp"
#include "ae-transform.hpp"
#include <numbers>

namespace qcut::transitions::ae {

class Twist {
  Sampler image_;
  AEInputs inputs_;
  std::vector<std::uint8_t> dark_, front_, back_;
  struct Vertex { float x, y, u, v; };

  struct Projection {
    float angle, light, cosine, sine;

    explicit Projection(double phase) {
      const float half = float((phase > .5 ? 225 : 45) * std::numbers::pi / 180) / 2;
      const float y = std::sin(half);
      cosine = 1 - 2 * y * y;
      sine = 2 * std::cos(half) * y;
      angle = float(std::min(phase, 1 - phase) * 180) * radians;
      light = std::max(0.f, .77f * std::sin(float(phase) * 180 * radians));
    }
  };

  static float roll(float value) {
    if (value <= .5f) return 0;
    return 1 - std::sqrt(std::sqrt(std::max(0.f, 4 * value * (1 - value))));
  }

  static void apply(Color& color, float opacity, bool white, bool overlay) {
    const float src = white ? std::min(1.f, opacity * 1000) : 0;
    const float alpha = color[3] / 255;
    for (int k = 0; k < 3; ++k) {
      const float c = color[k] / std::max(.255f, color[3]);
      const float mixed = overlay ? (c < .5f ? 2 * c * src : 1 - 2 * (1 - c) * (1 - src))
                                  : (white ? std::max(c, src) : std::min(c, src));
      color[k] = 255 * (c * alpha * (1 - opacity) + opacity * (src * (1 - alpha) + mixed * alpha));
    }
    color[3] = 255 * (opacity + alpha * (1 - opacity));
  }

  static Color shade(Color pixel, float u, float v, float strength) {
    const float shadow = roll(v) * strength;
    const float light = roll(u) * strength;
    apply(pixel, shadow * .5f, false, false);
    apply(pixel, shadow, false, true);
    apply(pixel, shadow, false, true);
    apply(pixel, light * .5f, true, false);
    apply(pixel, light, true, true);
    apply(pixel, light, true, true);
    return pixel;
  }

  void triangle(Pixels src, Output dst, Vertex a, Vertex b, Vertex c, float strength) {
    const float dx = b.x - a.x, dy = b.y - a.y, ex = c.x - a.x, ey = c.y - a.y;
    const float det = dx * ey - dy * ex;
    if (std::abs(det) < 1e-8f) return;
    // Coverage uses snapped vertices. Interpolation uses their original positions.
    const auto snap = [](float x) { return std::nearbyint(x * 256) / 256; };
    const float x0 = snap(a.x), y0 = snap(a.y);
    const float ax = snap(b.x) - x0, ay = snap(b.y) - y0;
    const float bx = snap(c.x) - x0, by = snap(c.y) - y0;
    const float area = ax * by - ay * bx;
    if (area == 0) return;
    const float dir = area > 0 ? 1 : -1;
    const auto edge = [](float ux, float uy, float vx, float vy) {
      return ux * vy > uy * vx || (ux * vy == uy * vx && (uy > 0 || (uy == 0 && ux < 0)));
    };
    const int minX = std::max(0, int(std::min({a.x, b.x, c.x})));
    const int maxX = std::min(int(image_.width - 1), int(std::max({a.x, b.x, c.x})));
    const int minY = std::max(0, int(std::min({a.y, b.y, c.y})));
    const int maxY = std::min(int(image_.height - 1), int(std::max({a.y, b.y, c.y})));
    for (int y = minY; y <= maxY; ++y) {
      for (int x = minX; x <= maxX; ++x) {
        const float px = x + .5f - a.x, py = y + .5f - a.y;
        const float p = (px * ey - py * ex) / det, q = (dx * py - dy * px) / det;
        const float sx = x + .5f - x0, sy = y + .5f - y0;
        if (!edge(ax * dir, ay * dir, sx, sy) ||
            !edge((bx - ax) * dir, (by - ay) * dir, sx - ax, sy - ay) ||
            !edge(-bx * dir, -by * dir, sx - bx, sy - by)) continue;
        const float u = a.u + (b.u - a.u) * p + (c.u - a.u) * q;
        const float v = a.v + (b.v - a.v) * p + (c.v - a.v) * q;
        const auto pixel = texture(image_, src, {u, 1 - v});
        storeColor(dst, 4 * (y * image_.width + x), shade(pixel, u, v, strength));
      }
    }
  }

  void draw(Pixels src, Output dst, const Projection& p, bool back) {
    // The scene sets 144 vertices per axis, overriding the component default.
    constexpr int side = 144;
    std::array<Vertex, side> previous, current;
    std::fill(dst.begin(), dst.end(), 0);
    const float inv = 1 / (p.cosine * p.cosine + p.sine * p.sine);
    const float c = p.cosine * inv * .67f, s = p.sine * inv * .67f;
    const float gain = 1 / (c * c + s * s);
    for (int i = 0; i < side; ++i) {
      for (int j = 0; j < side; ++j) {
        const float u = float(j) / (side - 1), v = float(i) / (side - 1);
        const float x = float(2 * j + 1 - side) / (side - 1);
        const float y = float(2 * i + 1 - side) / (side - 1);
        const float depth = x * s + y * c - 1;
        const float wave = std::cos(depth * p.angle);
        const float width = (x * c - y * s) * (back ? std::abs(wave) : std::max(0.f, wave));
        const float px = (width * c + (depth + 1) * s) * gain;
        const float py = ((depth + 1) * c - width * s) * gain;
        current[j] = {(1 + px) * .5f * image_.width, (1 - py) * .5f * image_.height, u, v};
      }
      if (i > 0) {
        for (int j = 0; j < side - 1; ++j) {
          triangle(src, dst, previous[j], previous[j + 1], current[j], p.light);
          triangle(src, dst, previous[j + 1], current[j + 1], current[j], p.light);
        }
      }
      previous = current;
    }
  }

#ifdef QCUT_METAL_AE_TWIST
  bool metal(Pixels a, Pixels b, Output out, const Projection& p, float scale) const;
#endif

 public:
  Twist(std::size_t width, std::size_t height) : image_(width, height) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double t = std::round(progress * 1'000'000) / 1'000'000 * .99999;
    const auto key = [&](double start, double end, Easing curve) {
      if (t < start) return 0.;
      if (t >= end) return 1.;
      return curve.sample((t - start) / (end - start));
    };
    const float amount = -key(.033333, .5, {.943439364, 0, .688446927, 1});
    const double phase = key(.033333, .966667, {.45, .13, .37, .93});
    const float scale = 1 - .13 * (key(.033333, .433333, {.593231912, 0, .56444455, 1}) -
                                   key(.433333, .966667, {.357290676, 0, .284464416, 1}));
    dark_.resize(out.size());
    adjustBrightness(image_, a, dark_, amount);
    a = dark_;
    if (phase > .5f) std::swap(a, b);
    const Projection projection(phase);
#ifdef QCUT_METAL_AE_TWIST
    if (metal(a, b, out, projection, scale)) return;
#endif
    front_.resize(out.size());
    back_.resize(out.size());
    draw(a, front_, projection, false);
    draw(b, back_, projection, true);
    parallelPass(image_, dark_, [&](float, float, std::size_t i) {
      auto pixel = readColor(front_, i);
      const float weight = pixel[3] / 255;
      for (int k = 0; k < 4; ++k) pixel[k] = std::lerp(float(back_[i + k]), pixel[k], weight);
      return pixel;
    });
    parallelPass(image_, out, [&](float x, float y, std::size_t) {
      const auto uv = Placement{.5f, .5f, scale}.inverse(x / image_.width, y / image_.height);
      return uv.inside() ? texture(image_, dark_, uv) : Color{};
    });
  }
};

}  // namespace qcut::transitions::ae
