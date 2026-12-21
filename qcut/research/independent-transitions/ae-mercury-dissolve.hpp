#pragma once
#include "ae-keyframes.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions {
class MercuryDissolve {
  struct Particle {
    float x, y, u, v, stretch, size;
  };
  Sampler image_, plane_;
  AEInputs inputs_;
  std::vector<Particle> droplets_;
  std::vector<std::uint8_t> map_;
  const ae::Track<1> tension_{
      {1.72, 1.92, {0}, {2.16}, {.166666667, .166666667, .833333333, .833333333}}};
  const ae::Track<1> size_{
      {1.76, 3.28, {0}, {1.91}, {.684832441, -.008397009, .377631565, .99653883}}};
  static float fraction(float value) { return value - std::floor(value); }
  static float mixSeed(float x, float y) {
    const float a = fraction(x * 13.517f), b = fraction(y * 13.517f);
    const float bias = std::fma(b, a + 22.541f, a * (b + 22.541f));
    return (a + bias + (b + bias)) * (b + bias);
  }
  void emit() {
    const float aspect = float(plane_.height) / plane_.width;
    // At the fixed emitter time of 65, births occur at 60 per 20-second lifetime.
    for (int i = 1; i <= 195; i++) {
      const float elapsed = std::fma(float(i), -1.f / 60, 3.25f);
      if (elapsed < 0) break;
      float seed = i + std::floor(elapsed) * .353f;
      float age = fraction(elapsed);
      auto draw = [&] {
        float roll = fraction(mixSeed(seed + .233f, 7.19f));
        seed = fraction(mixSeed(seed + .541f, roll));
        return roll;
      };
      const float random = 2 * draw(), power = .5f + draw();
      float size = age < .1f ? std::pow(age * 10, power)
                             : 1 - std::pow(std::min(1.f, (age - .1f) / .8f), power);
      seed = fraction(mixSeed(i + 1.513f, fraction(mixSeed(seed, .723f))));
      const float sx = (draw() - .5f) * .63f, sy = (draw() - .5f) * .93f;
      const float horizontal = fraction(mixSeed(seed + .233f, 7.19f));
      // The last lane folds the salt into the large value before subtracting its integer part.
      const float phase = mixSeed(seed + .541f, horizontal);
      const float vertical = fraction(mixSeed((phase + .233f) - std::floor(phase), 7.19f));
      const float vx = (.5f - horizontal) * .6f * aspect, vy = (.5f - vertical) * .6f * aspect;
      const float dt = age * 2;
      const float x = .507813f - (sx + dt * vx) * aspect;
      const float y = 1.05859f - (sy + dt * (vy + .175f * dt));
      const float speed = std::max(1.e-8f, std::hypot(vx, vy + .35f * dt));
      droplets_.push_back(
          {x, y, vx / speed, (vy + .35f * dt) / speed, 1 / (1 + .5f * speed), size * random});
    }
  }

  void field(float gain, float radius) {
    const float w = plane_.width, h = plane_.height, longest = std::max(w, h);
    const float softness = 3 * gain;
    std::vector<float> radii;
    for (auto& p : droplets_) {
      const float r = p.size * gain * .1f * radius;
      radii.push_back(r * r);
    }
    // Preserve birth order for the smooth union. Work across a scanline to
    // vectorize independent distances without reordering particle merges.
    ae::parallelRows<8192>(plane_, [&](std::size_t first, std::size_t end) {
      std::vector<float> row(plane_.width);
      for (auto y = first; y < end; ++y) {
        std::fill(row.begin(), row.end(), 1e4f);
        for (std::size_t i = 0; i < droplets_.size(); ++i) {
          const auto& p = droplets_[i];
          const float dy = (1 - (y + .5f) / h - p.y) * (h / longest);
          const float r = radii[i];
          for (std::size_t x = 0; x < row.size(); ++x) {
            const float dx = ((x + .5f) / w - p.x) * (w / longest);
            const float s = (dx * p.u + dy * p.v) * p.stretch, t = dy * p.u - dx * p.v;
            const float d = (s * s + t * t - r) / (r + .0001f);
            const float a = std::max(0.f, .5f - std::abs(d - row[x]) / softness);
            row[x] = std::min(row[x], d) - softness * .5f * a * a;
          }
        }
        for (std::size_t x = 0; x < row.size(); ++x) {
          const float level = std::sqrt(std::clamp(-row[x] * .2f, 0.f, 1.f));
          const auto i = (y * plane_.width + x) * 4;
          float value = level * 255;
          for (int c = 0; c < 3; c++) {
            map_[i + c] = std::uint8_t(value);
            value = fraction(value) * 255;
          }
          map_[i + 3] = std::uint8_t(std::nearbyint(255 * smoothStep(0, .1f, level)));
        }
      }
    });
  }

 public:
  MercuryDissolve(std::size_t w, std::size_t h)
      : image_(w, h),
        plane_(std::max<std::size_t>(1, w / 2), std::max<std::size_t>(1, h / 2)),
        map_(4 * plane_.width * plane_.height) {
    emit();
  }
  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double time = 1.6 + 1.64 * timeProgress(progress);
    const float influence = tension_.at(time).value()[0];
    if (influence <= 0) {
      std::copy(a.begin(), a.end(), out.begin());
      return;
    }
    field(influence, size_.at(time).value()[0]);
    const bool even = image_.width % 2 == 0 && image_.height % 2 == 0;
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t i) {
      const float u = x / image_.width, v = y / image_.height;
      auto texture = [&](float du, float dv) {
        // Even source dimensions put the taps on exact quarter-texel weights.
        if (even) return plane_.sampleXY(map_, x * .5f + du, y * .5f + dv);
        auto p = ae::texture(plane_, map_, {u + du * 2 / image_.width, v + dv * 2 / image_.height});
        for (auto& value : p) value = std::floor(value * 16 + .5f) / 16;
        return p;
      };
      auto height = [](Color value) {
        return (value[0] + value[1] / 255 + value[2] / 65025) / 255;
      };
      auto mask = texture(0, 0);
      auto base = readColor(a, i);
      if (mask[3] == 0) return base;
      float nx = (height(texture(-1, 0)) - height(texture(1, 0))) * .5f;
      float ny = (height(texture(0, -1)) - height(texture(0, 1))) * .5f;
      float nz = height(mask) * .07f;
      auto color = ae::texture(image_, b, {ae::mirror(u + nx), ae::mirror(v + ny)});
      // A -2 degree distant light and a front-facing eye share this half-vector.
      const float alignment = (nx * .9993908f + ny * .0348995f + nz * 1.8f) /
                              std::sqrt(std::max(1.e-16f, 4.24f * (nx * nx + ny * ny + nz * nz)));
      const float light = .74f * std::pow(std::max(0.f, alignment), 25.f);
      for (auto& c : color) c *= mask[3] / 255;
      for (int c = 0; c < 3; c++) color[c] += (51 + .8f * color[c]) * light;
      return ae::normal(base, ae::quantize(color));
    });
  }
};
}  // namespace qcut::transitions
