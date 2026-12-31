#pragma once

#include "camera-optics.hpp"
#include "sampling-rgba8.hpp"
namespace qcut::transitions::camera {
// Only the first horizontal/vertical pair can become active in the soft preset.
inline void prismGlow(const Sampler& surface, Output frame, Output temp, float glow) {
  glow = std::clamp(glow, 0.f, .72f);
  std::array<float, 256> linear{}, highlights{};
  const float exposure = 1 + .1f * glow;
  const float threshold = 1 - .5f * glow;
  for (int i = 0; i < 256; ++i) {
    const float f = i / 255.f;
    linear[i] = std::pow(f, 2.2f);
    // The extraction target stores display values. The blend linearizes them on read.
    highlights[i] = std::nearbyint(255 * (f < threshold ? .1f * f * f / threshold : f));
  }
  const auto blend = [&](float base, float light, float opacity) {
    const float amount = linear[int(base)];
    return 255 * std::pow(std::min(1.f, (amount + (1 - amount) * linear[int(light)] * opacity) *
                                            exposure),
                          1.f / 2.2f);
  };
  if (glow < .5f) {
    std::array<float, 256> lut{};
    for (int i = 0; i < 256; ++i) lut[i] = blend(i, highlights[i], .6f * glow);
    ae::parallelPass(surface, frame, [&](float, float, std::size_t id) {
      return Color{lut[frame[id]], lut[frame[id + 1]], lut[frame[id + 2]],
                   std::min(255.f, frame[id + 3] * exposure)};
    });
    return;
  }
  const float factor = 1 + .5f * glow;
  const float step = 4 * glow / factor, count = 4 * glow * factor;
  // At peak mix .72, the effective tap count is 3.9168.
  std::array<float, 4> weights{};
  float total = 1;
  for (int i = 1; i < int(count); ++i) {
    const float d = 15 * i / (4 * count);
    weights[i] = std::exp(-.5f * d * d);
    total += 2 * weights[i];
  }
  auto blur = [&](Pixels src, float x, float y, float dx, float dy) {
    Color c = Scene::sample(surface, src, x, y);
    for (int k = 0; k < 3; ++k) c[k] = linear[int(c[k])];
    for (int i = 1; i < int(count); ++i) {
      const auto a = Scene::sample(surface, src, x + dx * i, y + dy * i);
      const auto b = Scene::sample(surface, src, x - dx * i, y - dy * i);
      for (int k = 0; k < 3; ++k) c[k] += (linear[int(a[k])] + linear[int(b[k])]) * weights[i];
    }
    for (int k = 0; k < 3; ++k) c[k] = std::nearbyint(255 * std::pow(c[k] / total, 1.f / 2.2f));
    c[3] = 255;
    return c;
  };
  ae::parallelPass(surface, temp, [&](float, float, std::size_t id) {
    return Color{highlights[frame[id]], highlights[frame[id + 1]], highlights[frame[id + 2]], 255};
  });
  std::vector<std::uint8_t> horizontal(frame.size());
  ae::parallelPass(surface, horizontal,
                   [&](float x, float y, std::size_t) { return blur(temp, x, y, step, 0); });
  const float opacity = 2.2f * std::pow(.05f, 1.f / 8);
  ae::parallelPass(surface, frame, [&](float x, float y, std::size_t id) {
    auto c = blur(horizontal, x, y, 0, step);
    for (int k = 0; k < 3; ++k) {
      const float layer = std::nearbyint(blend(temp[id + k], c[k], opacity));
      c[k] = blend(frame[id + k], layer, .6f * glow);
    }
    return c;
  });
}

inline float prismStrength(float ms) {
  const auto ramp = [&](float a, float b) { return std::clamp((ms - a) / (b - a), 0.f, 1.f); };
  return std::clamp(
      .58f * ramp(120, 620) + .24f * ramp(620, 1280) - .82f * ramp(1280, 1860), 0.f, .82f);
}

inline void finishPrism(const Sampler& image, Output frame, Output out,
                        Output scratch, float ms) {
  const auto ramp = [&](float a, float b) { return std::clamp((ms - a) / (b - a), 0.f, 1.f); };
  const float glow = .46f * ramp(380, 960) + .26f * ramp(960, 1360) - .72f * ramp(1360, 1740);
  if (glow > 0) {
    prismGlow(Sampler(Scene::extent, Scene::extent), frame, scratch, glow);
  }
  projectSquare(image, frame, out);
}

inline void prism(const Sampler& image, Output input, Output out, std::vector<std::uint8_t>& post,
                  float ms) {
  const float m = prismStrength(ms);
  if (m == 0) return projectSquare(image, input, out);
  const float zoom = 2 * m * m;
  const float start = std::max(.01f, 1.2f * m), end = std::max(.01f, .8f * m);
  const float u = 1 / (1 + zoom * (start - 1)), v = 1 / (1 + zoom * (end - 1));
  const float hue = std::sqrt(.7f * m);
  const float smooth = .4f * m;
  const int n =
      std::floor(std::lerp(2.f, std::max(2.f, 80 * (start - end) * zoom), smooth * smooth));
  struct Tap {
    Color w;
    float scale, p;
  };
  std::vector<Tap> taps;
  taps.reserve(n + 1);
  Color sum{};
  float total = 0;
  for (int i = 0; i <= n; ++i) {
    const float f = float(i) / n;
    const float p = std::pow(std::max(.001f, 1 - f), 1 + 2 * (start - end));
    Color weights{0, 0, 0, 1};
    for (int k = 0; k < 3; ++k)
      weights[k] = p * std::lerp(.01f, std::max(0.f, 1 - std::abs(2 - 2 * f - k)), hue);
    for (int k = 0; k < 4; ++k) sum[k] += weights[k];
    total += p;
    taps.push_back({weights, std::lerp(u, v, f), p});
  }
  // Normalize the neutral and dispersed samples separately before mixing.
  for (auto& t : taps)
    for (int k = 0; k < 4; ++k) t.w[k] = std::lerp(t.p / total, t.w[k] / sum[k], hue);
  auto uv = [](float x) { return Scene::extent * (1 - std::abs(1 - std::abs(x))); };
  const Sampler square(Scene::extent, Scene::extent);
  post.resize(input.size());
  ae::parallelPass(square, post, [&](float x, float y, std::size_t) {
    Color result{};
    for (const auto& t : taps) {
      const auto c =
          rgba8::sampleBytesXY(square, input, uv(.5f + (x / square.width - .5f) * t.scale),
                               uv(.5f + (y / square.height - .5f) * t.scale));
      for (int j = 0; j < 4; ++j) result[j] += c[j] * t.w[j];
    }

    return result;
  });
  finishPrism(image, post, out, input, ms);
}
}  // namespace qcut::transitions::camera
