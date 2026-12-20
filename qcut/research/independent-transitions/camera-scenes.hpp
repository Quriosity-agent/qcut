#pragma once

#include "depth-effect.hpp"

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

inline float quad(float t) {
  const float a = std::min(t, 1 - t);
  return t < .5f ? 2 * a * a : 1 - 2 * a * a;
}
inline float cubic(float t) {
  const float a = std::min(t, 1 - t);
  return t < .5f ? 4 * a * a * a : 1 - 4 * a * a * a;
}

inline Scene spring(Pixels a, Pixels b, float ms) {
  const float k =
      ms <= 1400 ? sine(progress(ms, 200, 200)) : std::cos(pi * .5f * progress(ms, 1400, 400));
  Scene scene({5 * k, 0, 10 + 5 * k});
  for (int i = 0; i < 5; i++) {
    scene.box(a, {6.f * i - 12, 0, -20}, X * 3, Y * 15, Z * .01f, .2f, .2f * i);
  }
  for (int i = 0; i < 5; i++) {
    const float t = .7f * progress(ms, 100 + 60 * i, 700);
    const float y = -.78f + 13.78f * std::exp(-4 * t) * std::cos(9.5f * t);
    const float x = 2.f * i - 4;
    scene.box(b, {x, y, 0}, X, Y * 5, Z * .01f, .2f, .2f * i);
  }
  return scene;
}

inline Scene steps(Pixels a, Pixels b, float ms) {
  Scene scene({0, 0, 10}, Composite::Straight, 0);
  scene.add(b, {0, 0, -.1f}, X * 5, Y * 5);
  constexpr int delays[] = {200, 400, 400, 600};
  for (int r = 0; r < 4; r++)
    for (int c = 0; c < 4; c++) {
      const float t = cubic(progress(ms, delays[c], 1400));
      const float y = std::lerp(3.75f - 2.5f * r, c % 2 ? -15.f : 15.f, t);
      const float gain = 1 - cubic(progress(ms, delays[c] + 400, 1000));
      scene.add(a, {2.5f * c - 3.75f, y, .1f}, X * 1.25f, Y * 1.25f, .25f, .25f * c, gain, false,
                .25f, .25f * r);
    }
  return scene;
}

inline Scene pivot(Pixels a, float ms) {
  const float d = ms <= 400 ? quad(progress(ms, 50, 350)) : 1 - quad(progress(ms, 400, 350));
  Scene scene({0, 0, 15 + 4 * d}, Composite::Replace, 0);
  // The original quaternion to Euler conversion locks pitch near a quarter turn.
  const float pitch = ms <= 60 ? 0 : quad(progress(ms, 50, 266.7f)) * pi * .5f;
  const float yaw = ms > 326.7f ? quad(progress(ms, 316.7f, 266.7f)) * pi * .5f : 0;
  const float roll = ms > 593.4f ? quad(progress(ms, 583.4f, 166.6f)) * pi * .5f : 0;
  auto spin = [&](Vec axis) {
    return axis.pitch(std::sin(pitch) > .999f ? pi * .5f : pitch)
               .yaw(yaw)
               .roll(std::cos(roll) > .999f ? 0 : roll) *
           5;
  };
  scene.box(a, {}, spin(X), spin(Y), spin(Z), 1, 0, quad(progress(ms, 50, 700)));
  return scene;
}

inline Scene roll(Pixels a, float ms) {
  const float d = ms <= 1000 ? quad(progress(ms, 50, 950)) : 1 - quad(progress(ms, 1000, 950));
  Scene scene({5 * d, 5 * d, 15 + 10 * d}, Composite::Replace);
  const float angle = quad(progress(ms, 50, 1900)) * 2 * pi;
  auto spin = [&](Vec axis) { return axis.roll(angle).yaw(angle) * 5; };
  scene.box(a, {}, spin(X), spin(Y), spin(Z));
  return scene;
}

inline Scene orbit(Pixels a, float ms) {
  // The initial sample for delayed tweens advances by 40 microseconds per pending
  // object. Use the middle row of each column until all ten rows move together.
  const float t = sine(ms <= 210 ? (2 + .04f * 101) / 1600 : progress(ms, 200, 1600)) * pi;
  const float h = std::sin(t), r = 12 + 5 * h;
  Scene scene({r * h, 2 * h, r * std::cos(t)}, Composite::Replace, 0);
  const float yaw = sine(progress(ms, 0, 1800)) * pi;
  const Vec dx = X.yaw(yaw) * .5f, dy = Y * 5, dz = Z.yaw(yaw) * 2;
  for (int i = 0; i < 10; i++) {
    const int delay = 200 + 60 * i;
    const float rank = (9 - i) * 10 + 4.5f + (delay <= 500);
    const float angle =
        sine(ms <= delay + 10 ? (2 + .04f * rank) / 1000 : progress(ms, delay, 1000)) * 2 * pi;
    const Vec origin = Vec{i - 4.5f + 8 * std::sin(angle), 0, 8 * (std::cos(angle) - 1)}.yaw(yaw);
    scene.add(a, origin + dx, dz * -1, dy, .1f, i * .1f);
    scene.add(a, origin - dx, dz, dy, .1f, i * .1f);
    scene.add(a, origin - dy, dx, dz, .1f, i * .1f, 1, false, .1f, .9f);
    scene.add(a, origin + dy, dx, dz * -1, .1f, i * .1f, 1, false, .1f, 0);
    scene.add(a, origin + dz, dx, dy, .1f, i * .1f);
    scene.add(a, origin - dz, dx * -1, dy, .1f, i * .1f);
  }
  return scene;
}

inline Scene fly(Pixels a, float ms) {
  Scene scene({0, 0, 8}, Composite::Straight, 0);
  constexpr int order[16] = {12, 4, 10, 13, 5, 0, 1, 6, 7, 2, 3, 8, 14, 9, 11, 15};
  struct Patch {
    Vec pos;
    float mix, row, col;
  };
  std::array<Patch, 16> pieces{};
  for (int i = 0; i < 16; i++) {
    const int c = i % 4, r = i / 4;
    const float t = ms - (200 + 100 * order[i]);
    const float start = 2.f * c - 3;
    const float radius = std::abs(start) + 2;
    const float mix = t <= 210 ? 0 : sine(progress(t, 200, 800));
    float x = start, z = 0;
    if (t > 1010)
      x = std::lerp(radius, start, sine(progress(t, 1000, 200)));
    else if (t > 210) {
      // At the end of a full turn, a float sine changes coplanar depth ordering.
      const double angle = 2 * std::numbers::pi * mix;
      x = radius * std::cos(angle);
      z = radius * std::sin(angle);
    } else if (t > 10)
      x += std::copysign(2 * sine(progress(t, 0, 200)), start);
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
  for (int i = 0; i < 10; i++) {
    const float y = quad(progress(ms, i % 2 ? 2000 : 1000, 3000)) * 10;
    scene.add(a, {i - 4.5f, y, 0}, X * .5f, Y * 5, .1f, i * .1f);
    scene.add(b, {i - 4.5f, y - 10, 0}, X * .5f, Y * 5, .1f, i * .1f);
  }
  return scene;
}

inline Scene shutters(Pixels a, float ms) {
  Scene scene({0, 0, 10});
  for (int i = 0; i < 10; i++) {
    const float k = sine(progress(ms, 50 + 120 * i, 800));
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
  const float d = ms <= 1000 ? sine(progress(ms, 50, 950)) : 1 - sine(progress(ms, 1000, 950));
  Scene scene({0, d * 1.2f, 10 - d * 1.2f}, Composite::Replace);
  for (int i = 0; i < 5; ++i) {
    const float angle = 2 * pi * circular(progress(ms, 50 + 120 * i, 600));
    scene.add(a, {0, 4 - 2.f * i, 0}, X * 5, Y.pitch(angle), 1, 0, sine(progress(ms, 200, 1200)),
              true, .2f, .2f * i);
  }
  return scene;
}

inline Scene voxel(Pixels a, float ms) {
  const float angle = sine(progress(ms, 200, 1600)) * pi;
  Scene scene({-10 * std::sin(angle), 4 * std::sin(angle), 10 * std::cos(angle)},
              Composite::Replace);
  for (int k = 0; k < 2; ++k) {
    const float delta = ms - 200 - 200 * k;
    // Both tweens share the position object. The second resets it to the initial
    // location on its first active frame, including the return portion of the orbit.
    const float t = delta <= 610 ? sine(progress(delta, 0, 600)) : 0;
    const float scale = 1 + t * (1 + .5f * k) / 3;
    for (int j = 0; j < 2; ++j)
      for (int i = 0; i < 2; ++i) {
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

inline Scene crane(Pixels a, float ms) {
  const float lift = ms <= 600 ? sine(progress(ms, 200, 400)) : 1 - sine(progress(ms, 1400, 400));
  const Vec eye{0, 6 * lift, 10 + 6 * lift};
  Scene scene(eye, Composite::Straight, 0);
  struct Panel {
    Vec center, u, v;
    float x, y;
  };
  std::array<Panel, 9> patches{};
  const float phase = ms <= 610 ? 0 : circular(progress(ms, 600, 400));
  const float angle = phase * 2 * pi;
  constexpr float half = 5.f / 3;
  constexpr int open[] = {5, 1, 6, 3, 0, 4, 7, 2, 8};
  constexpr int close[] = {0, 6, 1, 4, 8, 5, 2, 7, 3};
  constexpr Vec end[] = {{-3, 2, 3}, {0, 4, 0},    {3, 2, 3},  {-3, -2, 3}, {0, 0, 4},
                         {3, -2, 3}, {-3, -2, -3}, {0, -4, 0}, {3, -2, -3}};
  for (int i = 0; i < 9; i++) {
    const float x = i % 3 - 1, y = 1 - i / 3;
    const float t = ms < 1000 ? sine(progress(ms, 200 + 40 * close[i], 400))
                              : 1 - sine(progress(ms, 1000 + 40 * open[i], 400));
    const Vec pos = Vec{x, y, 0} * (2 * half * (1 - t)) + end[i] * t;
    constexpr int pitchSign[] = {1, 1, 1, -1, 0, -1, 1, -1, 1};
    const float pitch = pitchSign[i] * pi * .25f;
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
}  // namespace qcut::transitions::camera
