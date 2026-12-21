#pragma once

#include "camera-ripple.hpp"

namespace qcut::transitions::camera {
struct FlameBloom {
  const float strength, radius, threshold;
  const int taps;
  std::array<float, 4> weight{};
  float total = 0;

  explicit FlameBloom(float amount)
      : strength(std::clamp(amount, 0.f, 1.f)), radius(1 + 2 * strength),
        threshold(.8f - .2f * strength), taps(int(radius)) {
    for (int i = 0; i <= taps; ++i) {
      weight[i] = std::exp(-4.5f * i * i / (radius * radius));
      total += (i ? 2 : 1) * weight[i];
    }
  }

  Color light(const Sampler& work, Pixels src, std::size_t i, float x, float y) const {
    auto pixel = readColor(src, i);
    // Both axes sample the same unfiltered surface. The threshold is applied
    // to each axis before their highlights are averaged.
    auto axis = [&](float dx, float dy) {
      auto c = pixel;
      for (int j = 1; j <= taps; ++j) {
        auto p = work.sampleXY(src, x + dx * j, y + dy * j);
        auto q = work.sampleXY(src, x - dx * j, y - dy * j);
        for (int k = 0; k < 3; ++k) c[k] += (p[k] + q[k]) * weight[j];
      }
      const float luma = (.299f * c[0] + .587f * c[1] + .114f * c[2]) / (255 * total);
      const float boost = std::max(0.f, luma - threshold) / ((1 - threshold) * total);
      for (int k = 0; k < 3; ++k) c[k] *= boost;
      return c;
    };
    const auto h = axis(2 * radius, 0);
    const auto v = axis(0, 2 * radius);
    const float tint[] = {1 - .7f * strength, 1 - .3f * strength, 1};
    for (int k = 0; k < 3; ++k)
      pixel[k] += (h[k] + v[k]) * .75f * strength * tint[k];
    return pixel;
  }
};

inline void blueFlame(const Sampler& image, Pixels a, Pixels b, Output out,
                      std::vector<std::uint8_t>& plane, std::vector<std::uint8_t>& post, float ms) {
  constexpr int size = Scene::extent;
  const Sampler working(size, size);
  const float phase = quad(ranked(ms, 200, 1600, 1));
  const float threshold = phase * 1.2f - .1f;
  const float opacity = smoothStep(0, .1f, phase) * (1 - smoothStep(.9f, 1, phase));
  Scene scene({0, 0, 10}, Composite::Replace);
  scene.add(a, {0, 0, .005f}, X * 5, Y * 5);
  scene.drawSquare(plane, true, [&](const depth::Face&, float u, float v) {
    const float x = u * 5, y = (1 - v) * 5;
    const float noise = .5f * latticeNoise(x, y) + .25f * latticeNoise(2 * x, 2 * y) +
                        .125f * latticeNoise(4 * x, 4 * y);
    const float d = noise - threshold;
    const float w = smoothStep(-.01f, .01f, d);
    const float edge = (1 - smoothStep(0, .1f, std::abs(d))) * opacity;
    auto sample = [&](Pixels src) {
      return Scene::sample(image, src, u * image.width, v * image.height);
    };
    Color c;
    if (w == 0) c = sample(b);
    else if (w == 1) c = sample(a);
    else c = mixColor(sample(b), sample(a), w);
    c[1] += 204 * edge;
    c[2] += 510 * edge;
    c[3] = 255;
    return c;
  });

  // The second tween seeks from the unlit initial state after its 10 ms hold.
  Pixels surface = plane;
  if (ms <= 1010) {
    const FlameBloom bloom(sine(ranked(ms, 200, 800, 2)));
    post.resize(plane.size());
    ae::parallelPass(working, post, [&](float x, float y, std::size_t i) {
      return bloom.light(working, plane, i, x, y);
    });
    surface = post;
  }
  ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
    return Scene::sample(working, surface, x * size / image.width, y * size / image.height);
  });
}
}  // namespace qcut::transitions::camera
