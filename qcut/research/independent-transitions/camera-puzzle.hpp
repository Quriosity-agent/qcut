#pragma once

#include "camera-clock.hpp"
#include "camera-optics.hpp"
#include "projected-pass.hpp"
#include "sampling-rgba8.hpp"
#include <limits>
#ifdef QCUT_METAL_BOX
#include "box-raster.hpp"
#include "orbit-camera.hpp"
#endif

namespace qcut::transitions::camera {
// Keep the reverse faces of individual tiles visible from inside the tunnel.
inline void tileBox(Scene& scene, Pixels a, Vec pos, Vec dx, Vec dy, Vec dz, float uvSize,
                    int col, int row, float fade,
                    float nearZ = std::numeric_limits<float>::infinity()) {
  auto add = [&](Vec d, Vec u, Vec v) {
    scene.add(a, pos + d, u, v, uvSize, col * uvSize, fade, true, uvSize, row * uvSize);
  };
  if (pos.z + dz.z > nearZ) {
    // The GPU clips at the near plane before it snaps corners to the raster.
    // An unclipped wall loses that snap and leaves holes along shared corners.
    const float kept = (nearZ - pos.z + dz.z) / (2 * dz.z);
    if (kept <= 0) return;
    const Vec half = dz * kept, center = pos - dz + half;
    const float cut = uvSize * kept, rest = uvSize - cut;
    const float u = col * uvSize, v = row * uvSize;
    scene.add(a, center + dx, half * -1, dy, cut, u + rest, fade, true, uvSize, v);
    scene.add(a, center - dx, half, dy, cut, u, fade, true, uvSize, v);
    scene.add(a, center - dy, dx, half, uvSize, u, fade, true, cut, v + rest);
    scene.add(a, center + dy, dx, half * -1, uvSize, u, fade, true, cut, v);
    add(dz * -1, dx * -1, dy);
    return;
  }
  add(dx, dz * -1, dy);
  add(dx * -1, dz, dy);
  add(dy * -1, dx, dz);
  add(dy, dx, dz * -1);
  add(dz, dx, dy);
  add(dz * -1, dx * -1, dy);
}

inline double tunnelPath(double t) {
  if (t < .45) return t * t * t / (.45 * .45);
  const double d = (1 - t) / .55;
  return 1 - .55 * d * d * d * d;
}

template <typename Place>
inline void tunnelTiles(double ms, Place place, const TunnelClock& clock = {}) {
  struct Tile {
    int x, y;
    double delay;
    float z;
  };
  std::array<Tile, 100> tiles{};
  for (int i = 0; i < 100; ++i) {
    const int x = i / 10, y = i % 10;
    const double dx = x - 4.5, dy = y - 4.5;
    tiles[i] = {x, y, 400 * (1 - std::sqrt(dx * dx + dy * dy) / std::sqrt(40.5)), 0};
  }
  std::stable_sort(tiles.begin(), tiles.end(),
                   [](const Tile& p, const Tile& q) { return p.delay > q.delay; });
  for (int layer = 1; layer >= 0; --layer) {
    for (int i = 0; i < 100; ++i) {
      auto& tile = tiles[i];
      // Each cell registers the outgoing tween first, then the incoming one.
      const int index = 2 * (tile.x * 10 + tile.y) + layer;
      const double delay = tile.delay + 600 * layer;
      const double duration = layer ? 500 : 1000;
      // Seek samples pending tweens by rank and completed tweens at end + 2 ms.
      const int rank = layer ? i : i + 100;
      const double elapsed = ms <= delay + 10 ? 2 + .04 * rank
                           : ms >= delay + duration ? duration + 2 : ms - delay;
      const double age = elapsed - clock.startMs(index);
      if (age < 0) {
        // The incoming mesh starts at -26 before the first tween update.
        tile.z = layer ? -26 : -5;
        continue;
      }
      const double t = std::min(1., age / duration);
      tile.z = layer ? -200 + 175 * tunnelPath(t) : -5 + 21 * tunnelPath(t);
    }
    auto order = tiles;
    // Delay order governs tween sampling only. Coplanar faces are submitted
    // in the grid's original creation order, including at the end of a seek.
    std::sort(order.begin(), order.end(), [](const Tile& p, const Tile& q) {
      if (p.z != q.z) return p.z < q.z;
      return p.x != q.x ? p.x < q.x : p.y < q.y;
    });
    for (const auto& [x, y, delay, z] : order) {
      place(x, y, Vec{x - 4.5f, y - 4.5f, z}, layer);
    }
  }
}

inline Scene tunnel(Pixels a, Pixels b, double ms, const TunnelClock& clock = {}) {
  Scene scene({0, 0, 10}, Composite::Premultiplied, 255, false, 1200);
  // Keep both reconstructed endpoints inside the near plane after float rounding.
  const float nearZ = std::nextafter(10 - .1f, 0.f);
  tunnelTiles(ms, [&](int x, int y, Vec pos, int layer) {
    tileBox(scene, layer ? b : a, pos, X * .5f, Y * .5f, Z * (layer ? 25 : 5), .1f, x, 9 - y,
            1, nearZ);
  }, clock);
  return scene;
}

#ifdef QCUT_METAL_BOX
inline auto tunnelBoxes(double ms, const TunnelClock& clock = {}) {
  const depth::BoxView view{{0, 0, 10}};
  std::array<depth::BoxInstance, 200> boxes;
  int index = 0;
  tunnelTiles(ms, [&](int x, int y, Vec pos, int layer) {
    auto& box = boxes[index++];
    box = view.project(pos, {X, Y, Z * (layer ? 50 : 10)});
    box.uv = {x / 10.f, y / 10.f, .1f, .1f};
    box.amount = layer;
    box.rotateFloorTriangle = 1;
  }, clock);
  return boxes;
}
#endif

struct PanelLayout {
  Vec eye;
  double targetZ, pitch, wave;
};

inline PanelLayout panelLayout(double ms) {
  const auto ease = [](double t) { return .5 - .5 * std::cos(std::numbers::pi * t); };
  const double tilt = ease(ranked(ms, 200, 400, 4)) - ease(phaseAt(ms, 1400, 400));
  return {{float(5 * tilt), float(5 * tilt), float(10 + 3 * tilt)},
          2.5 * tilt, -std::numbers::pi * .5 * tilt,
          ease(ranked(ms, 600, 800, 3))};
}

template <typename Place>
inline void panelTiles(const PanelLayout& layout, Place place) {
  for (int col = 0; col < 8; ++col) {
    const double t = std::clamp((layout.wave - .08 * col) / .44, 0., 1.);
    const float z = t == 1 ? 0 : 5 * std::sin(2 * std::numbers::pi * t);
    for (int row = 0; row < 8; ++row) {
      const Vec center{1.25f * (col - 3.5f), 1.25f * (3.5f - row), z};
      place(col, row, center);
    }
  }
}

inline Scene panelSlice(Pixels a, double ms) {
  const auto layout = panelLayout(ms);
  const Vec target{0, 0, float(layout.targetZ)};
  Scene scene(layout.eye - target, Composite::Premultiplied, 255, false, 384);
  panelTiles(layout, [&](int col, int row, Vec center) {
    tileBox(scene, a, center.pitch(layout.pitch) - target, X * .625f,
            Y.pitch(layout.pitch) * .625f, Z.pitch(layout.pitch) * .01f, .125f, col, row, layout.wave);
  });
  return scene;
}

#ifdef QCUT_METAL_BOX
inline depth::BoxView panelView(depth::OrbitCamera& camera, double p) {
  const double ms = std::round(p * 1e6) * .002;
  const double pending = ms <= 1410 ? 1 - easedSine(ranked(ms, 1400, 400, 0)) : 1;
  // The eye is already stored in floats when lookAt reflects the double-precision target.
  const auto aim = [&](Vec eye, double target) {
    const float z = 2 * eye.z - target;
    camera.aim({eye.x, eye.y, z - eye.z});
    return camera.move(eye);
  };
  aim({float(5 * pending), float(5 * pending), float(10 + 3 * pending)}, 2.5 * pending);
  const auto pose = panelLayout(ms);
  return aim(pose.eye, pose.targetZ);
}

inline auto panelBoxes(const depth::BoxView& view, double ms) {
  const auto layout = panelLayout(ms);
  std::array<depth::BoxInstance, 64> boxes;
  const auto axes = depth::pitchAxes(layout.pitch);
  const depth::Axes size{X * 1.25f, axes.y * 1.25f, axes.z * .02f};
  panelTiles(layout, [&](int col, int row, Vec center) {
    auto& box = boxes[8 * row + col];
    box = view.project(axes.x * center.x + axes.y * center.y + axes.z * center.z, size);
    box.uv = {col * .125f, (7 - row) * .125f, .125f, .125f};
    box.amount = layout.wave;
  });
  depth::sortBackToFront(boxes);
  return boxes;
}

inline auto panelBoxes(double ms) {
  depth::OrbitCamera camera;
  return panelBoxes(panelView(camera, ms / 2000), ms);
}

inline auto springBoxes(double ms) {
  const auto layout = springLayout(ms);
  const auto view = depth::OrbitCamera{}.aim(layout.eye);
  std::array<depth::BoxInstance, 10> boxes;
  for (int i = 0; i < 5; ++i) {
    auto& back = boxes[i];
    back = view.project({6.f * i - 12, 0, -20}, {X * 6, Y * 30, Z * .02f});
    back.uv = {i / 5.f, 0, .2f, 1};
    back.amount = 0;
    auto& front = boxes[i + 5];
    front = view.project({2.f * i - 4, layout.heights[i], 0}, {X * 2, Y * 10, Z * .02f});
    front.uv = back.uv;
    front.amount = 1;
  }
  return boxes;
}
#endif

inline std::array<Vec, 3> rebuildEyes(double ms) {
  const auto lift = [](double h) {
    return Vec{float(h), float(h), float(12 + h)};
  };
  const Vec rise = lift(5 * (1 - std::cos(std::numbers::pi * ranked(ms, 50, 350, 78))));
  const double angle = std::atan2(22., 10.) + std::numbers::pi *
                         (1 - std::cos(std::numbers::pi * ranked(ms, 400, 1100, 67)));
  const double radius = std::sqrt(584.);
  const Vec orbit{float(radius * std::cos(angle)), 10, float(radius * std::sin(angle))};
  const double descent = std::numbers::pi * .5 * ranked(ms, 1500, 400, 0);
  const Vec settle = lift(ms >= 1900 ? 0 : 10 * std::cos(descent));
  // Pending tracks run in reverse start order, then completed and active tracks.
  if (ms <= 410) return {settle, orbit, rise};
  if (ms <= 1510) return {settle, rise, orbit};
  return {rise, orbit, settle};
}

template <typename Place>
inline void rebuildTiles(double ms, Place place) {
  struct Key {
    int delay;
    double depth;
  };
  constexpr Key motion[] = {
    {725, -6.1}, {350, 10.0}, {850, 7.9}, {550, 9.8},
    {1075, -9.5}, {225, -7.8}, {375, -6.8}, {800, 6.4},
    {500, 8.2}, {1025, -7.7}, {275, -9.4}, {650, 7.1},
    {875, -8.8}, {425, -10.0}, {775, -7.6}, {200, 9.6},
    {1000, 9.0}, {625, -8.4}, {525, -6.5}, {675, -9.7},
    {325, -8.9}, {950, 8.1}, {450, 6.9}, {900, 6.6},
    {700, 8.5}, {250, 8.7}, {975, -6.2}, {575, -7.2},
    {825, -9.9}, {400, 7.5}, {300, 6.3}, {1050, 6.8},
    {750, 9.3}, {475, -9.1}, {925, -7.4}, {600, 6.7},
  };
  const double settle = ms >= 1800 ? 0 : std::cos(phaseAt(ms, 1400, 400) * std::numbers::pi * .5);
  for (int i = 0; i < 36; ++i) {
    const int row = i / 6, col = i % 6;
    const auto [delay, depth] = motion[i];
    // At the 400 ms tie the tile is scheduled before the camera.
    const int rank = 74 - (delay - 200) / 25 + (delay < 400);
    const double fade = .5 - .5 * std::cos(std::numbers::pi * ranked(ms, delay, 320, rank));
    const Vec center{2.f * col - 5, 5 - 2.f * row, float(fade * settle * depth)};
    place(row, col, center, float(fade));
  }
}

inline Scene rebuild(Pixels a, double ms) {
  Scene scene(rebuildEyes(ms).back(), Composite::Premultiplied, 255, false, 216);
  rebuildTiles(ms, [&](int row, int col, Vec center, float fade) {
    tileBox(scene, a, center, X, Y, Z * .025f, 1.f / 6, col, row, fade);
  });
  return scene;
}

template <typename T>
inline T circularPulse(T t) {
  const T x = 2 * std::min(t, 1 - t);
  const T initial = T(.5) * (1 - std::sqrt(1 - x * x));
  return t < T(.5) ? initial : 1 - initial;
}

#ifdef QCUT_METAL_BOX
inline double rebuildTime(double p) { return std::round(p * 1e6) / 1e6 * 2000; }

inline depth::BoxView rebuildView(depth::OrbitCamera& camera, double p) {
  const auto eyes = rebuildEyes(rebuildTime(p));
  camera.aim(eyes[0]);
  camera.aim(eyes[1]);
  return camera.aim(eyes[2]);
}

using RebuildTrack = depth::OrbitTrack<rebuildView>;

inline auto rebuildBoxes(const depth::BoxView& view, double ms) {
  std::array<depth::BoxInstance, 36> boxes;
  rebuildTiles(ms, [&](int row, int col, Vec center, float fade) {
    auto& box = boxes[row * 6 + col];
    box = view.project(center, {X * 2, Y * 2, Z * .05f});
    box.uv = {col / 6.f, (5 - row) / 6.f, 1.f / 6, 1.f / 6};
    box.amount = fade;
  });
  std::stable_sort(boxes.begin(), boxes.end(), [](const auto& a, const auto& b) {
    return a.clip[3][3] > b.clip[3][3];
  });
  return boxes;
}

inline depth::BoxLens rebuildLens(double ms) {
  const double c = ms > 1510 ? 0 : circularPulse(ranked(ms, 100, 400, 76));
  const double b = ms > 1410 ? 0 : circularPulse(ranked(ms, 100, 500, 77));
  return {float(.0036 * c * c) * .1f, float(-.003 * c * c) * .1f,
          float(6 * b), float(.8 * b)};
}
#endif

struct Lens {
  float redX, redY, blur, amount, light;
  int taps;
};
inline Lens puzzleLens(bool panels, double ms) {
  if (panels) {
    const float t = phaseAt(ms, 1400, 400);
    const float ab = sine(ranked(ms, 200, 700, 5)) * std::sqrt(1 - t * t);
    const float pulse = std::exp2(10 * (phaseAt(ms, 200, 800) - 1)) * std::cos(t * pi * .5f);
    return {.05f * ab, -.05f * ab, 5, pulse, .8f, 14};
  }
  // The late tracks restart from zero on their first active sample.
  const float c = ms > 1510 ? 0 : circularPulse(float(phaseAt(ms, 100, 400)));
  const float b = ms > 1410 ? 0 : circularPulse(float(phaseAt(ms, 100, 500)));
  return {.00036f * c * c, .0003f * c * c, 6 * b, .8f * b, 1, 10};
}

inline void applyLens(const Sampler& image, Output src, Output dst,
                      std::vector<std::uint8_t>& post, Lens l) {
  constexpr int side = Scene::extent;
  using Axis = std::array<depth::projection::Tap, 14>;
  if (l.taps < 1 || l.taps > int(Axis{}.size())) throw std::invalid_argument("Invalid tap count");
  if (l.redX == 0 && l.redY == 0 && l.amount < .001f)
    return projectSquare(image, src, dst);
  splitChannels(src, post, l.redX, l.redY);
  if (l.amount < .001f) return projectSquare(image, post, dst);
  std::vector<Axis> cols(side), rows(side);
  for (int i = 0; i < l.taps; ++i) {
    const float f = float(i) / l.taps;
    const float d = std::sqrt(f) * l.blur * 2;
    const float dx = std::cos(f * 6.28318f) * d, dy = -std::sin(f * 6.28318f) * d;
    for (int j = 0; j < side; ++j) {
      cols[j][i] = depth::projection::tap<side>(j + .5f + dx, 4);
      rows[j][i] = depth::projection::tap<side>(j + .5f + dy, side * 4);
    }
  }
  depth::projectedPass<side>(image, src, [&](float x, float y, std::size_t id) {
    const Color center = readColor(post, id);
    const auto& col = cols[int(x)];
    const auto& row = rows[int(y)];
    rgba::Sample mx{}, c{};
    float total = 0;
    for (int i = 0; i < l.taps; ++i) {
      const auto& u = col[i];
      const auto& v = row[i];
      auto value = rgba::bilinear(post, u.low, u.high, v.low, v.high, u.weight, v.weight);
#if defined(__clang__) && __clang_major__ >= 16
      value = __builtin_elementwise_floor(value * 16.f + .5f) / 16.f;
#else
      for (int k = 0; k < 4; ++k) value[k] = rgba8::filteredByte(value[k]);
#endif
      const float y0 = (.299f * value[0] + .587f * value[1] + .114f * value[2]) / 255;
      const float cube = y0 * y0 * y0;
      const float gain = .4f + 539.45f * cube * cube * cube;
      total += gain;
      rgba::add(c, value, gain);
      for (int k = 0; k < 4; ++k) mx[k] = std::max(mx[k], value[k]);
    }
    Color blurred{};
    for (int k = 0; k < 4; ++k) {
      const float mean = c[k] / total;
      blurred[k] = std::lerp(mean, mx[k], mean * l.light / 255);
    }
    return mixColor(center, blurred, l.amount);
  });
  projectSquare(image, src, dst);
}
}  // namespace qcut::transitions::camera
