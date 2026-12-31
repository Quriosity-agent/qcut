#pragma once

#include "box-projection.hpp"
#include "depth-effect.hpp"
#include "camera-tween.hpp"

namespace qcut::transitions::camera {
using depth::Composite;
using depth::pi;
using depth::progress;
using depth::Scene;
using depth::sine;
using depth::Vec;
using depth::X;
using depth::Y;
using depth::Z;

// Quaternion to Euler conversion locks pitch near the vertical singularity.
inline bool locksPitch(float pitch) {
  return std::abs(std::sin(pitch)) >= .999f;
}

inline float quad(float t) {
  const float a = std::min(t, 1 - t);
  return t < .5f ? 2 * a * a : 1 - 2 * a * a;
}
inline float cubic(float t) {
  const float a = std::min(t, 1 - t);
  return t < .5f ? 4 * a * a * a : 1 - 4 * a * a * a;
}

struct SpringLayout {
  Vec eye;
  std::array<float, 5> heights;
};

inline SpringLayout springLayout(double ms) {
  constexpr double pi = std::numbers::pi;
  const double k = ms <= 1400 ? .5 - .5 * std::cos(pi * ranked(ms, 200, 200, 4))
                              : std::cos(pi * .5 * phaseAt(ms, 1400, 400));
  SpringLayout layout{{float(5 * k), 0, float(10 + 5 * k)}, {}};
  for (int i = 0; i < 5; ++i) {
    const double t = .7 * ranked(ms, 100 + 60 * i, 700, 5 - i + (i < 2));
    layout.heights[i] = 10.f + float(-10.78 + 13.78 * std::exp(-4 * t) * std::cos(9.5 * t));
  }
  return layout;
}

inline Scene spring(Pixels a, Pixels b, double ms) {
  const auto layout = springLayout(ms);
  Scene scene(layout.eye);
  scene.useSnappedFilteredMix();
  for (int i = 0; i < 5; ++i)
    scene.box(a, {6.f * i - 12, 0, -20}, X * 3, Y * 15, Z * .01f, .2f, .2f * i);
  for (int i = 0; i < 5; ++i)
    scene.box(b, {2.f * i - 4, layout.heights[i], 0}, X, Y * 5, Z * .01f, .2f, .2f * i);
  return scene;
}

inline Scene steps(Pixels a, Pixels b, float ms) {
  Scene scene({0, 0, 10}, Composite::Straight, 0);
  scene.useSnappedFilteredMix();
  scene.add(b, {0, 0, -.1f}, X * 5, Y * 5);
  constexpr int delays[] = {200, 400, 400, 600};
  for (int r = 0; r < 4; r++)
    for (int c = 0; c < 4; c++) {
      const float t = cubic(phaseAt(ms, delays[c], 1400));
      const float y = std::lerp(3.75f - 2.5f * r, c % 2 ? -15.f : 15.f, t);
      const float gain = 1 - cubic(phaseAt(ms, delays[c] + 400, 1000));
      scene.add(a, {2.5f * c - 3.75f, y, .1f}, X * 1.25f, Y * 1.25f, .25f, .25f * c, gain, false,
                .25f, .25f * r);
    }
  return scene;
}

inline Scene pivot(Pixels a, float ms) {
  const float d = ms <= 400 ? quad(phaseAt(ms, 50, 350)) : 1 - quad(phaseAt(ms, 400, 350));
  const depth::BoxView view{{0, 0, 15 + 4 * d}};
  Scene scene(view.eye, Composite::Replace, 0);
  scene.useSnappedFilteredMix();
  scene.useRasterDepth();
  // The original quaternion to Euler conversion locks pitch near a quarter turn.
  const float pitch = quad(phaseAt(ms, 50, 266.7)) * pi * .5f;
  const float yaw = quad(phaseAt(ms, 316.7, 266.7)) * pi * .5f;
  const float roll = quad(phaseAt(ms, 583.4, 166.6)) * pi * .5f;
  auto spin = [&](Vec axis) {
    return axis.pitch(std::sin(pitch) > .999f ? pi * .5f : pitch)
               .yaw(yaw)
               .roll(std::cos(roll) > .999f ? 0 : roll) *
           5;
  };
  const Vec x = spin(X), y = spin(Y), z = spin(Z);
  const auto box = view.project({}, {x * 2, y * 2, z * 2});
  scene.box(a, {}, x, y, z, 1, 0, quad(phaseAt(ms, 50, 700)), 1, 0, &box.clip);
  return scene;
}

inline Scene roll(Pixels a, double ms) {
  const float d = ms <= 1000 ? quad(scriptTween(ms, 50, 950, 3, 1))
                             : 1 - quad(scriptTween(ms, 1000, 950, 0, 2));
  Scene scene({5 * d, 5 * d, 15 + 10 * d}, Composite::Replace);
  scene.useSnappedFilteredMix();
  const float angle = quad(scriptTween(ms, 50, 1900, 2, 0)) * 2 * std::numbers::pi;
  auto spin = [&](Vec axis) { return axis.roll(angle).yaw(angle) * 5; };
  scene.box(a, {}, spin(X), spin(Y), spin(Z));
  return scene;
}

inline Scene orbit(Pixels a, double ms) {
  constexpr auto pi = std::numbers::pi;
  auto arc = [&](int delay, double duration, int rank = 0) {
    return .5 - .5 * std::cos(pi * ranked(ms, delay, duration, rank));
  };
  const double t = arc(200, 1600, 101) * pi;
  const double h = std::sin(t), r = 12 + 5 * h;
  // Coplanar voxels resolve equal depth in draw order. The 10x10 grid
  // contributes at most three front faces per cell.
  Scene scene({float(r * h), float(2 * h), float(r * std::cos(t))}, Composite::Replace, 0, false,
              300, depth::DepthTest::LessEqual);
  scene.useSnappedFilteredMix();
  const float yaw = arc(0, 1800) * pi;
  const Vec dx = X.yaw(yaw) * .5f, dy = Y * .5f, dz = Z.yaw(yaw) * 2;
  for (int j = 0; j < 10; ++j)
    for (int i = 0; i < 10; i++) {
      const int delay = 200 + 60 * i;
      const int rank = (9 - i) * 10 + j + (delay < 500);
      const double angle = arc(delay, 1000, rank) * 2 * pi;
      const Vec origin =
          Vec{float(i - 4.5 + 8 * std::sin(angle)), 4.5f - j, float(8 * (std::cos(angle) - 1))}.yaw(
              yaw);
      auto add = [&](Vec delta, Vec u, Vec v) {
        scene.add(a, origin + delta, u, v, .1f, i * .1f, 1, false, .1f, j * .1f);
      };
      add(dx, dz * -1, dy);
      add(dx * -1, dz, dy);
      add(dy * -1, dx, dz);
      add(dy, dx, dz * -1);
      add(dz, dx, dy);
      add(dz * -1, dx * -1, dy);
    }
  return scene;
}

inline Scene fly(Pixels a, double ms) {
  Scene scene({0, 0, 8}, Composite::Straight, 0);
  scene.useSnappedFilteredMix();
  constexpr int order[16] = {12, 4, 10, 13, 5, 0, 1, 6, 7, 2, 3, 8, 14, 9, 11, 15};
  struct Patch {
    Vec pos;
    float mix, row, col;
  };
  std::array<Patch, 16> pieces{};
  for (int i = 0; i < 16; i++) {
    const int c = i % 4, r = i / 4;
    const double t = ms - (200 + 100 * order[i]);
    const float start = 2.f * c - 3;
    const float radius = std::abs(start) + 2;
    const float mix = sine(phaseAt(t, 200, 800));
    float x = start, z = 0;
    if (t > 1010)
      x = std::lerp(radius, start, sine(phaseAt(t, 1000, 200)));
    else if (t > 210) {
      // At the end of a full turn, a float sine changes coplanar depth ordering.
      const double angle = 2 * std::numbers::pi * mix;
      x = radius * std::cos(angle);
      z = radius * std::sin(angle);
    } else if (t > 10)
      x += std::copysign(2 * sine(phaseAt(t, 0, 200)), start);
    pieces[i] = {{x, 3.f - 2 * r, z}, mix, r * .25f, c * .25f};
  }
  std::stable_sort(pieces.begin(), pieces.end(),
                   [](auto& p, auto& q) { return p.pos.z < q.pos.z; });
  for (auto piece : pieces)
    scene.add(a, piece.pos, X, Y, .25f, piece.col, piece.mix, false, .25f, piece.row);
  return scene;
}

inline Scene slices(Pixels a, Pixels b, float ms) {
  Scene scene({0, 0, 10}, Composite::Replace);
  scene.useSnappedFilteredMix();
  for (int i = 0; i < 10; i++) {
    const float y = quad(progress(ms, i % 2 ? 2000 : 1000, 3000)) * 10;
    scene.add(a, {i - 4.5f, y, 0}, X * .5f, Y * 5, .1f, i * .1f);
    scene.add(b, {i - 4.5f, y - 10, 0}, X * .5f, Y * 5, .1f, i * .1f);
  }
  return scene;
}

inline Scene shutters(Pixels a, float ms) {
  Scene scene({0, 0, 10});
  scene.useSnappedFilteredMix();
  scene.useRasterDepth();
  for (int i = 0; i < 10; i++) {
    const float k = sine(ranked(ms, 50 + 120 * i, 800, 9 - i));
    const float angle = k * 2 * pi;
    const float x = i - 4.5f - 6 * std::min(k, 1 - k);
    scene.box(a, {x, 0, -1}, X.yaw(angle) * .5f, Y * 5, Z.yaw(angle), .1f, i * .1f, k);
  }
  return scene;
}

inline float circular(float t) {
  const float a = 2 * std::min(t, 1 - t);
  return .5f + .5f * std::copysign(std::sqrt(1 - a * a), t - .5f);
}

inline Scene blinds(Pixels a, float ms) {
  const float d = ms <= 1000 ? sine(ranked(ms, 50, 950, 7)) : 1 - sine(progress(ms, 1000, 950));
  Scene scene({0, d * 1.2f, 10 - d * 1.2f}, Composite::Replace);
  scene.useSnappedFilteredMix();
  for (int i = 0; i < 5; ++i) {
    const float angle = 2 * pi * circular(ranked(ms, 50 + 120 * i, 600, 5 - i + (i < 2)));
    scene.add(a, {0, 4 - 2.f * i, 0}, X * 5, Y.pitch(angle), 1, 0, sine(ranked(ms, 200, 1200, 4)),
              true, .2f, .2f * i);
  }
  return scene;
}

inline Scene voxel(Pixels a, float ms) {
  const float angle = sine(ranked(ms, 200, 1600, 17)) * pi;
  Scene scene({-10 * std::sin(angle), 4 * std::sin(angle), 10 * std::cos(angle)},
              Composite::Replace);
  for (int k = 0; k < 2; ++k) {
    const float delta = ms - 200 - 200 * k;
    for (int j = 0; j < 2; ++j)
      for (int i = 0; i < 2; ++i) {
        // Eight return tweens and a wipe precede the two groups of four.
        const int rank = (k ? 9 : 13) + 2 * j + i;
        // The return tween resets this same position on its first active frame.
        const float t = delta <= 610 ? sine(ranked(delta, 0, 600, rank)) : 0;
        const float scale = 1 + t * (1 + .5f * k) / 3;
        const Vec p = Vec{i * 4.f - 2, 2 - 4.f * j, 2.f * k - 1} * scale;
        auto face = [&](Vec center, Vec u, Vec v, int x, int y) {
          scene.add(a, p + center, u, v, .5f, x * .5f, 1, false, .5f, y * .5f);
        };
        face(X * 2, Z * -1, Y * 2, 1 - k, j);
        face(X * -2, Z, Y * 2, k, j);
        face(Y * 2, X * 2, Z * -1, i, 1 - k);
        face(Y * -2, X * 2, Z, i, k);
        face(Z, X * 2, Y * 2, i, j);
        face(Z * -1, X * -2, Y * 2, 1 - i, j);
      }
  }
  return scene;
}

inline Vec foldedAxis(Vec axis, float pitch, float roll, float t) {
  // Normalized interpolation from the identity quaternion to the folded tile.
  const float q = std::cos(pitch) * std::cos(roll) * t + 1 - t;
  const Vec v = Vec{std::sin(pitch) * std::cos(roll), -std::sin(pitch) * std::sin(roll),
                    std::cos(pitch) * std::sin(roll)} *
                t;
  return axis + v.cross(v.cross(axis) + axis * q) * (2 / (v.dot(v) + q * q));
}

inline constexpr int craneOpen[] = {5, 1, 6, 3, 0, 4, 7, 2, 8};
inline constexpr int craneClose[] = {0, 6, 1, 4, 8, 5, 2, 7, 3};
inline constexpr Vec craneDestination[] = {{-3, 2, 3}, {0, 4, 0},    {3, 2, 3},  {-3, -2, 3}, {0, 0, 4},
                         {3, -2, 3}, {-3, -2, -3}, {0, -4, 0}, {3, -2, -3}};
inline constexpr int cranePitch[] = {1, 1, 1, -1, 0, -1, 1, -1, 1};

inline Scene crane(Pixels a, float ms) {
  const float lift = ms <= 600 ? sine(phaseAt(ms, 200, 400)) : 1 - sine(phaseAt(ms, 1400, 400));
  // Fuse explicitly, in the order of clang's default contraction on ARM. One
  // rounding step in the eye can move an entire panel edge to the next row.
  Vec eye{0, 6 * lift, std::fma(6.f, lift, 10.f)};
  // Recover the vertical offset from the camera half-angle. Subpixel
  // differences at shallow pitches can change an entire snapped panel edge.
  const float distance = std::sqrt(std::fma(eye.z, eye.z, eye.y * eye.y));
  const float halfPitch = std::acos(std::sqrt(.5f * (1 + eye.z / distance)));
  eye.y = distance * std::sin(2 * halfPitch);
  Scene scene(eye, Composite::Straight, 0);
  struct Panel {
    Vec center, u, v;
    float x, y;
  };
  std::array<Panel, 9> patches{};
  const float phase = circular(phaseAt(ms, 600, 400));
  scene.useSnappedFilteredMix();
  const float angle = phase == 1 ? 0 : phase * 2 * pi;
  constexpr float half = 5.f / 3;
  for (int i = 0; i < 9; i++) {
    const float x = i % 3 - 1, y = 1 - i / 3;
    const float t = ms < 1000 ? sine(phaseAt(ms, 200 + 40 * craneClose[i], 400))
                              : 1 - sine(phaseAt(ms, 1000 + 40 * craneOpen[i], 400));
    const Vec pos = Vec{x, y, 0} * (2 * half * (1 - t)) + craneDestination[i] * t;
    const float pitch = cranePitch[i] * pi * .25f;
    const float roll = (y < 0 ? x : -x) * pi * .125f;
    auto turn = [&](Vec axis) { return foldedAxis(axis, pitch, roll, t); };
    auto rotate = [&](Vec axis) {
      const auto f = turn(Z);
      if (std::abs(f.y) > .999f) {
        const auto right = turn(X);
        return axis.pitch(std::copysign(pi * .5f, -f.y))
            .yaw(std::atan2(-right.z, right.x))
            .yaw(angle);
      }
      return turn(axis).yaw(angle);
    };
    auto center = pos.yaw(angle) + rotate(Z) * .005f;
    patches[i] = {center, rotate(X) * half, rotate(Y) * half, (x + 1) / 3, (1 - y) / 3};
  }
  std::stable_sort(patches.begin(), patches.end(), [&](const auto& p, const auto& q) {
    return eye.dot(p.center) < eye.dot(q.center);
  });
  for (const auto& patch : patches) {
    scene.add(a, patch.center, patch.u, patch.v, 1.f / 3, patch.x, phase, true, 1.f / 3, patch.y);
  }
  return scene;
}

// Four cells enter per wave. The reveal order stays fixed across seeks.
template <class Ease, class Place>
inline void mosaicTiles(double ms, Ease ease, Place place) {
  constexpr int group[] = {
      6, 12, 1, 10, 2, 8, 14, 4,
      10, 4, 14, 8, 0, 6, 12, 2,
      9, 3, 13, 7, 15, 5, 11, 1,
      7, 0, 11, 5, 15, 9, 3, 13,
      2, 12, 6, 14, 4, 10, 0, 8,
      4, 8, 12, 1, 10, 2, 14, 6,
      11, 5, 15, 3, 9, 0, 13, 7,
      1, 9, 5, 11, 7, 3, 13, 15,
  };
  for (int i = 0; i < 64; ++i) {
    const auto phase = ease(ranked(ms, 50, 1750, i + 64));
    place(i, -6 * phase, 1, 1 - phase, false);
  }
  for (int i = 0; i < 64; ++i) {
    const auto phase = ease(ranked(ms, 200 + 40 * group[i], 900, 4 * (15 - group[i])));
    place(i, 0, phase, phase, true);
  }
}

#ifdef QCUT_METAL_BOX
inline auto mosaicBoxes(double ms) {
  const depth::BoxView view{{0, 0, 10}};
  std::array<depth::BoxInstance, 128> boxes;
  const auto add = [&](int i, float z, float scale, float gain, bool incoming) {
    const int x = i % 8, y = i / 8;
    const Vec center{(x - 3.5f) * 1.25f, (3.5f - y) * 1.25f, z};
    auto& box = boxes[i + (incoming ? 64 : 0)];
    box = view.project(center, {X * (1.25f * scale), Y * (1.25f * scale), Z * (.01f * scale)});
    box.uv = {x * .125f, (7 - y) * .125f, .125f, .125f};
    box.amount = incoming;
    box.dispersion = gain;
  };
  mosaicTiles(ms, easedSine, add);
  return boxes;
}
#endif

inline Scene mosaic(Pixels a, Pixels b, double ms) {
  Scene scene({0, 0, 10}, Composite::Premultiplied, 255, false, 768);
  auto add = [&](int i, float z, float scale, float gain, bool incoming) {
    const auto src = incoming ? b : a;
    if (gain <= .0001f) return;
    const int x = i % 8, y = i / 8;
    const Vec origin{(x - 3.5f) * 1.25f, (3.5f - y) * 1.25f, z};
    const Vec dx = X * (.625f * scale), dy = Y * (.625f * scale), dz = Z * (.005f * scale);
    auto face = [&](Vec move, Vec u, Vec v) {
      scene.add(src, origin + move, u, v, .125f, x * .125f, gain, true, .125f, y * .125f);
    };
    // Thin translucent side faces still contribute along the outer silhouette.
    face(dx, dz * -1, dy);
    face(dx * -1, dz, dy);
    face(dy * -1, dx, dz);
    face(dy, dx, dz * -1);
    face(dz, dx, dy);
    face(dz * -1, dx * -1, dy);
  };
  mosaicTiles(ms, sine, add);
  return scene;
}
}  // namespace qcut::transitions::camera
