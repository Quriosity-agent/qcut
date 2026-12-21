#pragma once

#include "camera-puzzle.hpp"

namespace qcut::transitions::camera {

// Each seek replays one fixed draw stream. Random order and motion in the original
// are chosen once at scene creation, never per frame.
class ScatterStream {
  std::uint32_t state_ = 27;

 public:
  float next() {
    state_ = 1664525U * state_ + 1013904223U;
    return state_ * (1.f / 4294967296.f);
  }
  void shuffle(int* begin, int n) {
    for (int i = n - 1; i > 0; --i) std::swap(begin[i], begin[std::min(i, int((i + 1) * next()))]);
  }
};

inline Scene tileRise(Pixels a, double ms) {
  Scene scene({0, 0, 19.5f}, Composite::Replace, 255, false, 216);
  ScatterStream stream;
  int order[36];
  const auto ring = [](int i) {
    const int x = 2 * (i % 6) - 5, y = 2 * (i / 6) - 5;
    return x * x + y * y;
  };
  for (int i = 0; i < 36; ++i) order[i] = i;
  std::stable_sort(order, order + 36, [&](int i, int j) { return ring(i) < ring(j); });
  for (int first = 0; first < 36;) {
    int end = first + 1;
    while (end < 36 && ring(order[end]) == ring(order[first])) ++end;
    stream.shuffle(order + first, end - first);
    first = end;
  }
  for (int i = 0; i < 36; ++i) {
    const float delay = 50 + 25 * i;
    const float rise = 1 - std::cos(phaseAt(ms, delay, 500) * pi * .5);
    const float fall = sine(phaseAt(ms, delay + 500, 500));
    const float z = (stream.next() - .5f) * 3 * (rise - fall);
    const float dx = (stream.next() - .5f) * 2.4f * (rise - fall);
    const float s = 1.5f + .15f * (rise - fall);
    const int x = order[i] % 6, y = order[i] / 6;
    tileBox(scene, a, {3 * x - 7.5f + dx, 7.5f - 3 * y, z}, X * s, Y * s, Z * s, 1.f / 6, x, y,
            .5f * (rise + fall));
  }
  return scene;
}

inline Scene spaceCollage(Pixels a, double ms) {
  const float travel = sine(ranked(ms, 50, 350, 78)) - sine(phaseAt(ms, 1500, 400));
  Scene scene({10 * travel, 10 * travel, 12 + 10 * travel}, Composite::Premultiplied, 255, false,
              216);
  ScatterStream stream;
  int order[36], rank[36];
  for (int i = 0; i < 36; ++i) order[i] = i;
  stream.shuffle(order, 36);
  for (int i = 0; i < 36; ++i) rank[order[i]] = i;
  const float settle = std::cos(phaseAt(ms, 1400, 400) * pi * .5);
  const float fade = sine(ranked(ms, 200, 1200, 75));
  for (int i = 0; i < 36; ++i) {
    const int x = i % 6, y = i / 6;
    const float progress = sine(phaseAt(ms, 200 + 680. * rank[i] / 35, 520));
    const float z = 20 * (stream.next() - .5f) * progress * settle;
    tileBox(scene, a, {2.f * x - 5, 5 - 2.f * y, z}, X, Y, Z * .005f, 1.f / 6, x, y, fade);
  }
  return scene;
}

inline Lens collageLens(double ms) {
  const float c = ms > 1210 ? 0 : sine(phaseAt(ms, 200, 1000));
  const float b = ms > 1110 ? 0 : sine(phaseAt(ms, 240, 860));
  return {.01375f * c * c, -.01375f * c * c, 9.5f * b, .48f * b, .35f * b, 12};
}

inline Scene screenSpin(Pixels a, Pixels b, double ms) {
  const float t = depth::quintic(phaseAt(ms, 0, 2500));
  const float s = depth::quintic(phaseAt(ms, 0, 1250)) - depth::quintic(phaseAt(ms, 1250, 1250));
  const Vec target{5 * t, 0, 5 * (1 - t)};
  Scene scene(Z.yaw(t * pi * .5f) * 15 - target, Composite::Replace, 255);
  ScatterStream stream;
  const auto face = [&](Pixels src, Vec normal, Vec dx, Vec dy, bool mirror = false) {
    const Vec center = normal * (5 + 3 * s) - target;
    for (int row = 0; row < 2; ++row) {
      for (int col = 0; col < 2; ++col) {
        const float dist = 2.5f + (1 + 2 * stream.next()) * s * .70710678f;
        const Vec point = center + dx * ((2 * col - 1) * dist) + dy * ((1 - 2 * row) * dist);
        const auto angle = [&]() { return (stream.next() - .5f) * pi * s / 3; };
        const float pitch = angle(), yaw = angle(), roll = angle();
        const auto axis = [&](Vec v) {
          v = v.roll(roll).yaw(yaw).pitch(pitch);
          return (dx * v.x + dy * v.y + dx.cross(dy) * v.z) * 2.5f;
        };
        scene.add(src, point, axis(X), axis(Y), mirror ? -.5f : .5f,
                  mirror ? 1 - col * .5f : col * .5f, 1, true, .5f, row * .5f);
      }
    }
  };
  face(a, Z, X, Y);
  face(b, X, Z, Y, true);
  face(b, Z * -1, X * -1, Y, true);
  face(a, X * -1, Z * -1, Y);
  face(a, Y, X, Z);
  face(b, Y * -1, X, Z * -1, true);
  return scene;
}

inline Color scatterColor(Color c) {
  const float alpha = c[3] / 255;
  const float mask = alpha * (2 - alpha);
  return mixColor(Color{0, 0, 0, 255}, c, mask);
}

}  // namespace qcut::transitions::camera
