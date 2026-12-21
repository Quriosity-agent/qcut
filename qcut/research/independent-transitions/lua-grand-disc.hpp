#pragma once
#include "ae-gaussian.hpp"
#include "ae-optics.hpp"
#include "lua-key.hpp"
#include "lua-optics.hpp"

namespace qcut::transitions {
class GrandDisc {
  using Buffer = std::vector<std::uint8_t>;
  Sampler image;
  AEInputs inputs;
  Buffer back, front, work, shade;
  Sampler field;
  Buffer noise;
  static constexpr float rad = 3.14159265f / 180;

  struct Sector {
    float start, cut, lead, tail;
    static float edge(float a) { return std::abs(std::sin(a * rad * 2)) * .0075f; }
    Sector(float angle, float width)
        : start((90 - angle) / 360), cut(width), lead(edge(angle)), tail(edge(angle - width * 360)) {}
    float weight(float t) const {
      if (cut >= 1) return 0;
      if (cut <= 0) return 1;
      const float f = t + start - std::floor(t + start);
      return smoothStep(lead, 0, f) + smoothStep(cut - tail, cut, f);
    }
  };

  void prepareNoise() {
    if (!noise.empty()) return;
    noise.resize(field.width * field.height * 4);
    auto grid = LuaOptics::channel(field, 0, 2, {3.11f, 10.71f});
    ae::parallelPass(field, noise, [&](float x, float y, std::size_t) {
      const auto n = grid.sample(int(x), int(field.height - y));
      Color px{};
      for (int k = 0; k < 2; ++k) {
        float value = 255 / (1 + std::exp(-3 * n[k]));
        px[k * 2] = std::floor(value);
        px[k * 2 + 1] = ae::Turbulence::fraction(value) * 255;
      }
      return px;
    });
  }

  void transform(Pixels src, Output dst, float strength, float degrees) {
    if (strength > 0) {
      prepareNoise();
      ae::Turbulence{strength, 0, 2, .25f, true}.warp(image, src, work, field, noise,
                                                      strength * 3 * image.width, image);
      src = work;
    }
    const float s = std::sin(degrees * rad), c = std::cos(degrees * rad);
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t) {
      float dx = x - image.width * .5f, dy = y - image.height * .5f;
      return ae::texture(image, src,
                         {ae::mirror(.5f + (dx * c - dy * s) / image.width),
                          ae::mirror(.5f + (dy * c + dx * s) / image.height)});
    });
  }

  Pixels sweep(float amount) {
    if (amount == 0) return work;
    const float arc = amount * rad * 1.8f;
    ae::parallelPass(image, front, [&](float x, float y, std::size_t i) {
      auto sum = readColor(work, i);
      const float dx = x - image.width * .5f, dy = y - image.height * .5f;
      const float n = 20 + .75f * std::abs(amount) * std::hypot(dx / image.width, dy / image.height);
      const float angle = arc / n;
      const float c = std::cos(angle), s = std::sin(angle);
      float total = 1, xx = dx, yy = dy;
      for (int k = 1; k <= n; ++k) {
        const float next = xx * c + yy * s;
        yy = yy * c - xx * s;
        xx = next;
        ae::UV uv{.5f + xx / image.width, .5f + yy / image.height};
        if (!uv.inside()) continue;
        auto p = ae::texture(image, work, uv);
        for (int j = 0; j < 4; ++j) sum[j] += p[j];
        ++total;
      }
      for (auto& v : sum) v /= total;
      return sum;
    });
    return front;
  }

 public:
  GrandDisc(std::size_t w, std::size_t h)
      : image(w, h),
        back(w * h * 4),
        front(back.size()),
        work(back.size()),
        shade(back.size()),
        field(std::max<std::size_t>(1, w / 4), std::max<std::size_t>(1, h / 4)) {}
  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image, a, b, out, progress)) return;
    inputs.prepare(a, b);
    const double frame = timeProgress(progress) * 38.;
    const float noiseA = LuaKey::sample(frame, {{5, 0}, {19, 0.05}, {37, 0}});
    const float angleA = LuaKey::sample(frame, {{5, 0, {1. / 3, 0, 0.8333333333, 1}}, {37, -360}});
    const float noiseB = LuaKey::sample(
        frame, {{0, 0, {1. / 3, 0, 2. / 3, 1}}, {18, 0.05, {1. / 3, 0, 2. / 3, 1}}, {28, 0}});
    const float angleB =
        LuaKey::sample(frame, {{0, 535, {0.3337811931, 0.411780657, 0.9417592921, 0.9531805353}},
                               {18, 104.4711832, {0.138367057, 0.3605222478, 0.1161378273, 0.9841718316}},
                               {31, 0}});
    const float spin = LuaKey::sample(frame, {{5, 0}, {20, 4}, {26, 0}});
    const float shadow = LuaKey::sample(frame, {{6.625, 0}, {7.625, 0.32}});
    const float lens = LuaKey::sample(
        frame, {{5, 0, {1. / 3, 0, 2. / 3, 1}}, {21, 27, {1. / 3, 0, 2. / 3, 1}}, {31.875, 0}});
    const float goldWidth = LuaKey::sample(
        frame, {{4, 1, {1. / 3, 0, 2. / 3, 0.5641761274}},
                {8.686523438, 0.77, {1. / 3, 0.3581431827, 2. / 3, 0.5147566508}},
                {13.88085938, 0.4597859955, {1. / 3, 1.392417229, 2. / 3, -0.1555773832}},
                {17, 0.3948692821, {1. / 3, 0.2227045733, 2. / 3, 0.9609997808}},
                {20, 0.07089337072, {0.07230021721, 0.5045932233, 0.2108273928, 0.9685016345}},
                {29, 0}});
    const float goldStart =
        LuaKey::sample(frame, {{4.129882813, 180, {1. / 3, 0, 2. / 3, -3.010477985}},
                               {5.171875, 179.8101048, {1. / 3, 0.08246549115, 2. / 3, 0.882165802}},
                               {8.686523438, 148.6603103, {1. / 3, 0.1177671853, 2. / 3, 0.9222580082}},
                               {13.88085938, 102.5975051, {1. / 3, 0.03277432993, 2. / 3, 0.9274153412}},
                               {17, 36.98643139, {1. / 3, 0.339204317, 2. / 3, 0.5589932075}},
                               {20, 23.48291387, {1. / 3, 0.7607841624, 2. / 3, 1}},
                               {29, 0}});
    const float whiteWidth = LuaKey::sample(
        frame, {{4.625, 1, {1. / 3, 0, 2. / 3, 0.5641756569}},
                {9.125, 0.77, {1. / 3, 0.4673870155, 2. / 3, 0.3667436607}},
                {15, 0.49, {1. / 3, 0.4540085141, 2. / 3, 0.6232149676}},
                {18.6875, 0.2448692821, {1. / 3, 0.3149330876, 2. / 3, 0.9448486429}},
                {20.875, 0.07089337072, {0.07230021721, 0.5838988939, 0.2108273928, 0.9635511142}},
                {30.875, 0}});
    const float whiteStart =
        LuaKey::sample(frame, {{4.75, 180, {1. / 3, 0, 2. / 3, -3.008394175}},
                               {5.75, 179.8101048, {1. / 3, 0.08247130856, 2. / 3, 0.8821574895}},
                               {9.125, 148.6603103, {1. / 3, 0.1387205753, 2. / 3, 0.9084259865}},
                               {15, 102.5975051, {1. / 3, 0.04035242542, 2. / 3, 0.9106322833}},
                               {18.6875, 36.98643139, {1. / 3, 0.2575887705, 2. / 3, 0.6651033263}},
                               {20.875, 23.48291387, {1. / 3, 0.8803547302, 2. / 3, 1}},
                               {30.875, 0}});
    const float cutWidth =
        LuaKey::sample(frame, {{5.5, 1, {1. / 3, 0, 2. / 3, 0.5641756569}},
                               {10, 0.77, {1. / 3, 0.4756740194, 2. / 3, 0.3555157114}},
                               {15.125, 0.53, {1. / 3, 0.3903172335, 2. / 3, 0.6760728337}},
                               {18.8125, 0.2448692821, {1. / 3, 0.3149330876, 2. / 3, 0.8898540864}},
                               {21, 0.07089337072, {0.0001, 0.0002733260999, 0.2108273928, 0.9603618367}},
                               {31.875, 0}});
    const float cutStart =
        LuaKey::sample(frame, {{5.625, 180, {1. / 3, 0, 2. / 3, -3.008394175}},
                               {6.625, 179.8101048, {1. / 3, 0.08247130856, 2. / 3, 0.8821574895}},
                               {10, 148.6603103, {1. / 3, 0.1210115656, 2. / 3, 0.9201162861}},
                               {15.125, 102.5975051, {1. / 3, 0.04035242542, 2. / 3, 0.9106322833}},
                               {18.8125, 36.98643139, {1. / 3, 0.2575887705, 2. / 3, 0.6651033263}},
                               {21, 23.48291387, {1. / 3, 0.9573857691, 2. / 3, 1}},
                               {31.875, 0}});

    transform(a, back, noiseA, -angleA);
    transform(b, front, noiseB, -angleB);
    Sector gold(goldStart, goldWidth), white(whiteStart, whiteWidth), cut(cutStart, cutWidth);
    const float shadeOpacity = shadow * .5f;
    const float w = image.width * .5f, h = image.height * .5f;
    ae::parallelPass(image, shade, [&](float x, float y, std::size_t i) {
      const float t = std::atan2(y - h, x - w) / (2 * 3.14159265f);
      const float coverage = cut.weight(t);
      const float u = gold.weight(t), v = white.weight(t);
      const Color tone{214, 175, 118, 255};
      auto base = readColor(back, i);
      auto top = readColor(front, i);
      for (int k = 0; k < 4; ++k) {
        base[k] = std::clamp(std::nearbyint(std::lerp(base[k], tone[k], u)), 0.f, 255.f);
        // White is authored at 255 times the normalized brightness; clamp after feathering.
        base[k] =
            std::clamp(std::nearbyint(base[k] * (1 - v) + 255 * v * (k == 3 ? 1.f : 255.f)), 0.f, 255.f);
        top[k] = std::nearbyint(top[k] * coverage);
      }
      storeColor(back, i, base);
      storeColor(front, i, top);
      return Color{0, 0, 0, top[3] * shadeOpacity};
    });
    float radius = 20 * shadow / .32f * std::clamp(1.f - (float(frame) - 24) * .8f / 6, .2f, 1.f);
    ae::GaussianBlur::fullResolution(image, shade, out, radius, work);
    ae::parallelPass(image, work, [&](float, float, std::size_t i) {
      auto bottom = readColor(back, i), top = readColor(front, i);
      for (int k = 0; k < 4; ++k)
        top[k] += bottom[k] * (1 - (k == 3 ? 0 : out[i + 3]) / 255.f) * (1 - top[3] / 255);
      return top;
    });
    // Blur the whole composite, including the angular edges and shadow.
    ae::radialLens(image, sweep(spin), out, lens, true, shade);
  }
};
}  // namespace qcut::transitions
