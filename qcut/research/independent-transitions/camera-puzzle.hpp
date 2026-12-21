#pragma once

#include "camera-optics.hpp"

namespace qcut::transitions::camera {
// Keep the reverse faces of individual tiles visible from inside the tunnel.
inline void tileBox(Scene& scene, Pixels a, Vec pos, Vec dx, Vec dy, Vec dz, float uvSize,
                    int col, int row, float fade) {
  auto add = [&](Vec d, Vec u, Vec v) {
    scene.add(a, pos + d, u, v, uvSize, col * uvSize, fade, true, uvSize, row * uvSize);
  };
  add(dx, dz * -1, dy);
  add(dx * -1, dz, dy);
  add(dy * -1, dx, dz);
  add(dy, dx, dz * -1);
  add(dz, dx, dy);
  add(dz * -1, dx * -1, dy);
}

inline float tunnelPath(double t) {
  if (t < .45) return t * t * t / (.45 * .45);
  const double d = (1 - t) / .55;
  return 1 - .55 * d * d * d * d;
}

inline Scene tunnel(Pixels a, Pixels b, double ms) {
  Scene scene({0, 0, 10}, Composite::Premultiplied, 255, false, 1200);
  struct Tile {
    int x, y;
    double delay;
    float z;
  };
  std::array<Tile, 100> tiles{};
  for (int i = 0; i < 100; ++i) {
    const int x = i / 10, y = i % 10;
    const double dx = x - 4.5, dy = y - 4.5;
    tiles[i] = {x, y, 400 * (1 - std::sqrt((dx * dx + dy * dy) / 40.5)), 0};
  }
  std::stable_sort(tiles.begin(), tiles.end(),
                   [](const Tile& p, const Tile& q) { return p.delay > q.delay; });
  for (int layer = 1; layer >= 0; --layer) {
    for (int i = 0; i < 100; ++i) {
      auto& tile = tiles[i];
      tile.z = layer == 0 ? -5 + 21 * tunnelPath(ranked(ms, tile.delay, 1000, i + 100))
                          : -200 + 175 * tunnelPath(ranked(ms, tile.delay + 600, 500, i));
    }
    auto order = tiles;
    std::stable_sort(order.begin(), order.end(),
                     [](const Tile& p, const Tile& q) { return p.z < q.z; });
    for (const auto& [x, y, delay, z] : order) {
      const Vec pos{x - 4.5f, y - 4.5f, z};
      const Vec sx = X * .5f, sy = Y * .5f, sz = Z * (layer ? 25 : 5);
      tileBox(scene, layer ? b : a, pos, sx, sy, sz, .1f, x, 9 - y, 1);
    }
  }
  return scene;
}

inline Scene panelSlice(Pixels a, double ms) {
  const float tilt = sine(ranked(ms, 200, 400, 4)) - sine(phaseAt(ms, 1400, 400));
  const float pitch = -pi * .5f * tilt;
  const float wave = sine(ranked(ms, 600, 800, 3));
  const Vec target{0, 0, 2.5f * tilt};
  Scene scene({5 * tilt, 5 * tilt, 10 + .5f * tilt}, Composite::Premultiplied, 255, false, 384);
  for (int col = 0; col < 8; ++col) {
    const float t = std::clamp((wave - .08f * col) / .44f, 0.f, 1.f);
    const float z = 5 * std::sin(2 * pi * t);
    for (int row = 0; row < 8; ++row) {
      const Vec center{1.25f * (col - 3.5f), 1.25f * (3.5f - row), z};
      tileBox(scene, a, center.pitch(pitch) - target, X * .625f, Y.pitch(pitch) * .625f,
              Z.pitch(pitch) * .01f, .125f, col, row, wave);
    }
  }
  return scene;
}

inline Scene rebuild(Pixels a, double ms) {
  struct Key {
    int delay;
    float depth;
  };
  constexpr Key motion[] = {
    {725, -6.1f}, {350, 10.0f}, {850, 7.9f}, {550, 9.8f},
    {1075, -9.5f}, {225, -7.8f}, {375, -6.8f}, {800, 6.4f},
    {500, 8.2f}, {1025, -7.7f}, {275, -9.4f}, {650, 7.1f},
    {875, -8.8f}, {425, -10.0f}, {775, -7.6f}, {200, 9.6f},
    {1000, 9.0f}, {625, -8.4f}, {525, -6.5f}, {675, -9.7f},
    {325, -8.9f}, {950, 8.1f}, {450, 6.9f}, {900, 6.6f},
    {700, 8.5f}, {250, 8.7f}, {975, -6.2f}, {575, -7.2f},
    {825, -9.9f}, {400, 7.5f}, {300, 6.3f}, {1050, 6.8f},
    {750, 9.3f}, {475, -9.1f}, {925, -7.4f}, {600, 6.7f},
  };
  const float rise = sine(ranked(ms, 50, 350, 78)) * std::cos(phaseAt(ms, 1500, 400) * pi * .5);
  const float angle = sine(phaseAt(ms, 400, 1100)) * 2 * pi;
  const Vec eye = Vec{10 * rise, 10 * rise, 12 + 10 * rise}.yaw(-angle);
  Scene scene(eye, Composite::Premultiplied, 255, false, 216);
  const float settle = std::cos(phaseAt(ms, 1400, 400) * pi * .5);
  for (int i = 0; i < 36; ++i) {
    const int row = i / 6, col = i % 6;
    // The camera turn at 400 ms sits between the two sets of staggered tiles.
    const int rank = 74 - (motion[i].delay - 200) / 25 + (motion[i].delay <= 400);
    const float fade = sine(ranked(ms, motion[i].delay, 320, rank));
    const Vec center{2.f * col - 5, 5 - 2.f * row, fade * settle * motion[i].depth};
    tileBox(scene, a, center, X, Y, Z * .025f, 1.f / 6, col, row, fade);
  }
  return scene;
}

struct Lens {
  float redX, redY, blur, amount, light;
  int taps;
};
inline Lens puzzleLens(bool panels, double ms) {
  const auto circ = [](float t) {
    const float x = 2 * std::min(t, 1 - t);
    const float v = .5f * (1 - std::sqrt(1 - x * x));
    return t < .5f ? v : 1 - v;
  };
  if (panels) {
    const float t = phaseAt(ms, 1400, 400);
    const float ab = sine(ranked(ms, 200, 700, 5)) * std::sqrt(1 - t * t);
    const float pulse = std::exp2(10 * (phaseAt(ms, 200, 800) - 1)) * std::cos(t * pi * .5f);
    return {.05f * ab, -.05f * ab, 5, pulse, .8f, 14};
  }
  // The late tracks restart from zero on their first active sample.
  const float c = ms > 1510 ? 0 : circ(phaseAt(ms, 100, 400));
  const float b = ms > 1410 ? 0 : circ(phaseAt(ms, 100, 500));
  return {.00036f * c * c, .0003f * c * c, 6 * b, .8f * b, 1, 10};
}

inline void applyLens(const Sampler& image, Output src, Output dst,
                      std::vector<std::uint8_t>& post, Lens l) {
  constexpr int side = Scene::extent;
  const Sampler surface(side, side);
  splitChannels(src, post, l.redX, l.redY);
  std::array<std::array<float, 2>, 14> offsets{};
  if (l.taps < 1 || l.taps > int(offsets.size())) throw std::invalid_argument("Invalid tap count");
  for (int i = 0; i < l.taps; ++i) {
    const float f = float(i) / l.taps;
    const float d = std::sqrt(f) * l.blur * 2;
    offsets[i] = {std::cos(f * 6.28318f) * d, -std::sin(f * 6.28318f) * d};
  }
  ae::parallelPass(surface, src, [&](float x, float y, std::size_t) {
    const Color center = Scene::sample(surface, post, x, y);
    if (l.amount < .001f) return center;
    Color mx{}, c{};
    float total = 0;
    for (int i = 0; i < l.taps; ++i) {
      const auto& d = offsets[i];
      const auto value = Scene::sample(surface, post, x + d[0], y + d[1]);
      const float y0 = (.299f * value[0] + .587f * value[1] + .114f * value[2]) / 255;
      const float cube = y0 * y0 * y0;
      const float gain = .4f + 539.45f * cube * cube * cube;
      total += gain;
      for (int k = 0; k < 4; ++k) {
        mx[k] = std::max(mx[k], value[k]);
        c[k] += gain * value[k];
      }
    }
    for (int k = 0; k < 4; ++k) {
      const float mean = c[k] / total;
      c[k] = std::lerp(mean, mx[k], mean * l.light / 255);
    }
    return mixColor(center, c, l.amount);
  });
  projectSquare(image, src, dst);
}
}  // namespace qcut::transitions::camera
