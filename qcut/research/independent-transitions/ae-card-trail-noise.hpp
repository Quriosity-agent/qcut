#pragma once
#include "ae-keyframes.hpp"
#include "ae-turbulence.hpp"
#include "ae-deep-glow.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions {
class CardTrailNoise {
  ae::DeepGlow halo_;
  std::vector<std::uint8_t> noise_;
  static constexpr ae::Easing linear{.166666667, .166666667, .833333333, .833333333};

  static Color hue(double t) {
    constexpr double times[]{0, .2, .44, .68, .92, 1.12, 1.36, 1.6, 1.8, 2};
    constexpr Color palette[]{{255, 0, 0},  {255, 0, 0},   {255, 78, 0}, {255, 204, 0},
                              {48, 255, 0}, {0, 114, 255}, {30, 0, 255}, {204, 0, 255},
                              {255, 0, 0},  {255, 0, 0}};
    const auto at =
        std::clamp<int>(std::upper_bound(std::begin(times), std::end(times), t) - times - 1, 0, 8);
    float f = linear.sample((t - times[at]) / (times[at + 1] - times[at]));
    return mixColor(palette[at], palette[at + 1], f);
  }
  static float frac(float x) { return x - std::floor(x); }
  static ae::UV gradient(float x, float y) {
    const float t = ae::Turbulence::phaseSeed(x, y);
    auto grad = [&](float f) {
      const auto [u, v] = ae::Turbulence::hash(x, y, f, 15.434f);
      const float q = u + (v + .523f);
      return ae::UV{frac(std::fma(q, v, t)), frac(std::fma(q, u, t))};
    };
    auto a = grad(34.532f + .3973f), b = grad((34.532f + 4.412f) + .3973f);
    return {2 * std::lerp(a.u, b.u, t) - 1, 2 * std::lerp(a.v, b.v, t) - 1};
  }
  struct Axis {
    std::vector<ae::Turbulence::Cell> cells;
    std::vector<int> knots;

    void prepare(std::vector<float>& positions, float extent, auto advance) {
      cells.clear();
      knots.clear();
      for (float& value : positions) {
        const float p = value * extent / 100;
        const int first = int(std::floor(p));
        const float f = p - first;
        if (knots.empty() || first > knots.back()) knots.push_back(first);
        if (first == knots.back()) knots.push_back(first + 1);
        cells.push_back({int(knots.size() - 2), f, smoothStep(0, 1, f)});
        value = advance(value);
      }
    }
  };

  struct Octave {
    Axis x, y;
    std::vector<ae::UV> gradients;

    void prepare(std::vector<float>& u, std::vector<float>& v, float width, float height) {
      constexpr float step = 1 / .7f;
      const float aspect = height / width, inverse = width / height;
      const float dy = -step / height;
      x.prepare(u, width, [](float p) { return p * step; });
      // Sub-octaves rotate in square coordinates, even at zero degrees.
      y.prepare(v, height, [&](float p) { return std::fma(p, step, dy) * aspect * inverse; });
      gradients.clear();
      gradients.reserve(x.knots.size() * y.knots.size());
      for (int j : y.knots)
        for (int i : x.knots) gradients.push_back(gradient(i, j));
    }

    float sample(std::size_t col, std::size_t row) const {
      const auto [x0, u, a] = x.cells[col];
      const auto [y0, v, b] = y.cells[row];
      const auto stride = x.knots.size();
      const auto* base = gradients.data() + y0 * stride + x0;
      const auto pair = [&](const ae::UV* p, float dy) {
        return std::lerp(p[0].u * u + p[0].v * dy, p[1].u * (u - 1) + p[1].v * dy, a);
      };
      return std::lerp(pair(base, v), pair(base + stride, v - 1), b);
    }
  };

  std::array<Octave, 10> layers_;
  std::vector<float> u_, v_;

  void generate(const Sampler& field, float offset) {
    u_.resize(field.width);
    v_.resize(field.height);
    for (std::size_t x = 0; x < field.width; ++x)
      u_[x] = (x + .5f) / field.width * 2 - 10;
    // Traverse texture rows bottom-up so both knot streams stay increasing.
    for (std::size_t y = 0; y < field.height; ++y)
      v_[y] = (1 - (field.height - y - .5f) / field.height - offset) / 8 - 10;
    const auto side = std::min(field.width, field.height);
    for (auto& layer : layers_) layer.prepare(u_, v_, 720.f * field.width / side, 720.f * field.height / side);
    ae::parallelPass(field, noise_, [&](float x, float y, std::size_t) {
      float total = 0, weight = 1, norm = 0;
      for (const auto& layer : layers_) {
        total += weight * layer.sample(std::size_t(x), field.height - 1 - std::size_t(y));
        norm += weight;
        weight *= .7f;
      }
      const float shade = 255 * (.5f + 11 * (total / norm * .5f - .07f));
      return Color{shade, shade, shade, 255};
    });
  }


 public:
  void draw(const Sampler& image, Output dst, double t) {
    const float offset = 5 - 4.1 * linear.sample(t * .5);
    const Sampler field(std::max<std::size_t>(1, image.width / 4),
                        std::max<std::size_t>(1, image.height / 4));
    noise_.resize(4 * field.width * field.height);
    generate(field, offset);
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t) {
      // The wipe samples the upscaled noise after an RGBA8 resolve.
      auto c = ae::texture(field, noise_, {x / image.width, y / image.height});
      for (auto& value : c) value = std::floor(value + (value < 128 ? 17.f : 15.f) / 32);
      const float visibility = smoothStep(.1f, .3f, y / image.height);
      for (auto& v : c) v *= visibility;
      return c;
    });

    const auto tint = hue(t);
    const auto light = halo_.threePass(image, dst);
    ae::parallelPass(image, dst, [&](float, float, std::size_t i) {
      auto glow = readColor(light, i), base = readColor(dst, i);
      for (int k = 0; k < 3; k++) {
        const float a = glow[k], b = tint[k];
        glow[k] = a < 127.5f ? 2 * a * b / 255 : 255 - 2 * (255 - a) * (255 - b) / 255;
      }
      // Coverage comes from the tinted glow, before restoring 6% of the source.
      glow[3] = std::max({glow[0], glow[1], glow[2]});
      for (int k = 0; k < 4; k++) glow[k] += .06f * base[k] * (1 - glow[k] / 255);
      return glow;
    });
  }
};
}  // namespace qcut::transitions
