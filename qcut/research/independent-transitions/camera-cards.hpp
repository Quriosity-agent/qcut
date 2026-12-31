#pragma once

#include "camera-optics.hpp"
#include "sampling-rgba8.hpp"
#ifdef QCUT_METAL_BOX
#include "box-raster.hpp"
#include "orbit-camera.hpp"
#endif

namespace qcut::transitions::camera {
using depth::quintic;

inline Scene filmDrop(Pixels a, Pixels b, double ms) {
  Scene scene({0, 0, 10}, Composite::Straight);
  scene.useSnappedFilteredMix();
  scene.add(b, {0, 0, -20}, X * 15, Y * 15, 1, 0, 0);
  const float t = quintic(scriptTween(ms, 400, 1600, 0, 3));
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

inline Scene photoFlip(Pixels a, Pixels b, double ms) {
  const double t = scriptTween(ms, 0, 2000, 1, 0);
  const bool reverse = t >= .5f;
  const float angle = std::exp2(20 * std::min(t, 1 - t) - 11) * std::numbers::pi;
  float distance = 0;
  if (ms < 1000) distance = std::exp2(-10 * scriptTween(ms, 0, 1000, 2, 1));
  if (ms > 1010) distance = std::exp2(10 * scriptTween(ms, 1000, 1000, 0, 2) - 10);
  Scene scene({0, 0, 15 - 5 * distance}, Composite::Straight);
  scene.useSnappedFilteredMix();
  if (!locksPitch(angle))
    scene.add(reverse ? b : a, {}, X * 5, Y.pitch(reverse ? -angle : angle) * 5);
  return scene;
}

inline Scene pageGlint(Pixels a, Pixels b, double ms) {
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

inline Scene flashFall(Pixels a, Pixels b, double ms) {
  Scene scene({0, 0, 10}, Composite::Straight);
  scene.box(b, {0, 0, -20}, X * 15, Y * 15, Z * .0005f, 1, 0, 0);
  scene.setBlend(Composite::Replace);
  const float t = quintic(scriptTween(ms, 400, 1600, 0, 3));
  auto rotate = [&](Vec v) { return v.roll(pi * .25f * t).pitch(pi * .5f * t); };
  scene.box(a, {0, -40 * t, -5 * t}, rotate(X) * 5, rotate(Y) * 5, rotate(Z) * .0005f);
  return scene;
}

inline void expose(const Scene& scene, const Sampler& image, std::vector<std::uint8_t>& surface,
                   Output out, bool opaque, double ms) {
  const float pulse = ms <= 310 ? ranked(ms, 200, 100, 3) : 1 - phaseAt(ms, 300, 100);
  const float gain = 1 + 2 * pulse * pulse * pulse * pulse * pulse;
  const float film = ranked(ms, 200, 200, 4);
  // A seek must reproduce the same grain even when frames arrive out of order.
  const auto seed = std::uint32_t(ms * 500);
  auto random = [&](float u, float v) {
    auto n = seed ^ (std::uint32_t(std::abs(u) * 65536) * 0x9e3779b1u) ^
             std::uint32_t(std::abs(v) * 65536);
    n ^= n >> 16;
    n *= 0x7feb352du;
    n ^= n >> 15;
    n *= 0x846ca68bu;
    return (n ^ (n >> 16)) * 0x1p-32f;
  };
  scene.draw(image, out, surface, opaque, [&](const depth::Face& f, float u, float v) {
    const float x = u * image.width, y = v * image.height;
    if (f.gain == 0) return Scene::sample(image, f.pixels, x, y);
    // Grain lands on the filtered value; the store rounds their sum once.
    auto c = rgba8::texel(Scene::sampleLinear(image, f.pixels, x, y));
    const float add = film * (30.6f * random(u, v) + (random(u, 0) >= .998f ? 45.9f : 0));
    for (int i = 0; i < 3; ++i) c[i] = std::min(255.f, c[i] * gain + add);
    return c;
  });
}

inline constexpr float glassExposure = 1.12690114f;

#ifdef QCUT_METAL_BOX
inline double glassPhase(double ms, double delay, double duration) {
  return .5 - .5 * std::cos(std::numbers::pi * phaseAt(ms, delay, duration));
}

inline depth::BoxView glassView(depth::OrbitCamera& camera, double p) {
  const double ms = std::round(p * 1e6) * .002;
  const double angle = 2 * std::numbers::pi * glassPhase(ms, 50, 1900);
  const Vec eye{float(10 * std::sin(angle)), 0, float(10 * std::cos(angle))};
  return camera.aim(eye, depth::RotationPath::KeyedYaw);
}

using GlassTrack = depth::OrbitTrack<glassView>;

inline depth::BoxInstance glassCard(const depth::BoxView& view, double ms) {
  auto card = view.project({}, {});
  card.amount = phaseAt(ms, 200, 1600);
  card.dispersion = .8 * (glassPhase(ms, 200, 300) - glassPhase(ms, 1500, 300));
  card.grain = .6 * (glassPhase(ms, 200, 400) - glassPhase(ms, 1400, 400));
  return card;
}

inline constexpr depth::BoxLens glassLens{.05f, .05f, 0, glassExposure};
#endif

inline void glassFlip(const Sampler& image, Pixels a, Pixels b, Output out,
                      std::vector<std::uint8_t>& buf, std::vector<std::uint8_t>& post, double ms) {
  const float angle = 2 * pi * sine(phaseAt(ms, 50, 1900));
  Scene scene(Z.yaw(angle) * 10, Composite::Replace, 0);
  scene.add(a, {}, X * 5, Y * 5, 1, 0, 1, true);
  const float shift = .016f * (sine(phaseAt(ms, 200, 300)) - sine(phaseAt(ms, 1500, 300)));
  const float amplitude = 45.9f * (sine(phaseAt(ms, 200, 400)) - sine(phaseAt(ms, 1400, 400)));
  const float t = phaseAt(ms, 200, 1600);
  const float c0 = std::cos(angle), s0 = std::sin(angle);
  const float side = Scene::extent;
  const float base = .25f * side / std::tan(53.1f * pi / 360);
  const float zl = 1 / (1 + .5f * s0), zr = 1 / (1 - .5f * s0);
  const auto snap = [](float a) { return std::nearbyint(a * 256) / 256; };
  const float hl = snap(base * zl), hr = snap(base * zr);
  const float left = snap(-c0 * base * zl), right = snap(c0 * base * zr);
  // Evaluate the grain on the 1/256-pixel raster used for coverage.
  // Texture sampling still uses the original ray-plane coordinates.
  scene.drawSquare(buf, true, [&](const depth::Face&, float u, float v) {
    const float depth = base * 2 / (1 - (u - .5f) * s0);
    const float x = std::floor((u - .5f) * depth * c0) + .5f;
    const float y = std::floor((.5f - v) * depth) + .5f;
    const float q = right == left ? u : std::clamp((x - left) / (right - left), 0.f, 1.f);
    const float z = (1 - q) * zl + q * zr;
    const float h = (1 - q) * hl + q * hr;
    const float uu = q * zr / z;
    const float vv = .5f + y / (2 * h);
    const float phase = std::fma(vv * 100 + t * 10, 78.233f, (uu * 100 + t * 10) * 12.9898f);
    const float n = std::sin(phase) * 43758.5453f;
    const float grain = amplitude * (n - std::floor(n));
    Color c{0, 0, 0, 255};
    for (unsigned k = 0; k < 3; ++k) {
      const float d = shift * (1.f - k);
      const float x = (u + (u - .5f) * d) * image.width;
      const float y = (v + (v - .5f) * d) * image.height;
      const float ca = Scene::sample(image, a, x, y)[k];
      const float cb = Scene::sample(image, b, x, y)[k];
      c[k] = std::min(255.f, std::lerp(ca, cb, t) + grain);
    }
    return c;
  });
  // The post passes keep their initial uniforms, including flicker time .1.
  splitChannels(buf, post, .05f, -.05f, glassExposure);
  projectSquare(image, post, out);
}
}  // namespace qcut::transitions::camera
