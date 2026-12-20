#pragma once

#include "camera-scenes.hpp"

namespace qcut::transitions::camera {
inline float quintic(float t) {
  const float a = std::min(t, 1 - t);
  const float delta = 16 * a * a * a * a * a;
  return t < .5f ? delta : 1 - delta;
}

inline Scene filmDrop(Pixels a, Pixels b, float ms) {
  Scene scene({0, 0, 10}, Composite::Straight);
  scene.add(b, {0, 0, -20}, X * 15, Y * 15, 1, 0, 0);
  const float t = quintic(ranked(ms, 400, 1600, 0));
  scene.add(a, {0, -30 * t, 0}, X.roll(-.2f * t) * 5, Y.roll(-.2f * t) * 5);
  return scene;
}

inline Color develop(Color c, float film, float flash) {
  const float gray = .299f * c[0] + .587f * c[1] + .114f * c[2];
  for (unsigned k = 0; k < 3; ++k) {
    const float sepia = gray * (1.2f - .2f * k);
    c[k] = std::min(255.f, std::lerp(std::lerp(c[k], sepia, film), 255.f, flash));
  }
  return c;
}

inline Scene photoFlip(Pixels a, Pixels b, float ms) {
  const float t = ranked(ms, 0, 2000, 1);
  const bool reverse = t >= .5f;
  const float angle = std::exp2(20 * std::min(t, 1 - t) - 11) * pi;
  float distance = 0;
  if (ms < 1000) distance = std::exp2(-10 * ranked(ms, 0, 1000, 2));
  if (ms > 1010) distance = std::exp2(10 * progress(ms, 1000, 1000) - 10);
  Scene scene({0, 0, 15 - 5 * distance}, Composite::Straight);
  // Suppress the edge-on frame before finite-precision rotation creates a sliver.
  if (t != .5f)
    scene.add(reverse ? b : a, {}, X * 5, Y.pitch(reverse ? -angle : angle) * 5);
  return scene;
}

inline Scene pageGlint(Pixels a, Pixels b, float ms) {
  const float zoom = 18 * (quad(phaseAt(ms, 200, 200)) - quad(phaseAt(ms, 1300, 200)));
  Scene scene({0, zoom, 10 + zoom}, Composite::Replace, 0);
  const float yaw = -pi * quad(phaseAt(ms, 200, 1100));
  const Vec axis = X.yaw(yaw) * 5;
  // The lit backing writes straight RGBA even on transparent input. The page
  // over it uses source alpha, so neither plane may borrow the other's blend.
  scene.box(b, {0, 0, -.01f}, X * 5, Y * 5, Z * .005f);
  scene.setBlend(Composite::Straight);
  scene.box(a, axis - X * 5, axis, Y * 5, Z.yaw(yaw) * .005f);
  return scene;
}

inline Color glint(Color c, float u, float center) {
  const float w = 1 - smoothStep(0, .1f, std::abs(u - center));
  for (auto& k : c) k = std::min(255.f, k + 255 * w * w);
  return c;
}
}  // namespace qcut::transitions::camera
