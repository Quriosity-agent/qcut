#pragma once

#include "perspective.hpp"
#ifdef QCUT_METAL_BOX
#include "box-raster.hpp"
#include "depth-hinges.hpp"
#include "page-motion.hpp"
#endif

namespace qcut::transitions::depth {
// A seek within the initial 10 ms evaluates the tween at its 2 ms startup sample.
inline float progress(float ms, float delay, float duration) {
  const float elapsed = ms <= delay + 10 ? 2 : ms - delay;
  return std::min(1.f, elapsed / duration);
}
inline float quintic(float t) {
  const float a = std::min(t, 1 - t);
  const float y = 16 * a * a * a * a * a;
  return t < .5f ? y : 1 - y;
}
inline float sine(float t) {
  return .5f - .5f * std::cos(pi * t);
}

inline float unfoldProgress(float ms) { return quintic(progress(ms, 300, 1400)); }

inline Scene unfold(Pixels a, Pixels b, float ms) {
  const float t = unfoldProgress(ms);
  const float gain = 1 - quintic(progress(ms, 300, 1000));
  Scene scene({0, 0, 10 - 5 * t});
  for (float side : {-1.f, 1.f}) {
    const float yaw = t * pi * .5f * side;
    const Vec center = Vec{side * 2.5f, 0, 2.5f}.yaw(yaw) - Z * 5;
    const Vec front = Z.yaw(yaw), right = X.yaw(yaw);
    const float offset = side < 0 ? 0 : .5f;
    scene.add(a, center + front * 2.5f, right * 2.5f, Y * 5, .5f, offset, gain);
    scene.add(b, center - right * (side * 2.5f), front * (side * 2.5f), Y * 5, .5f, offset);
  }
  return scene;
}

// The hinge is at x = 0. Fit the incoming page UVs to the same subpixel grid
// as its projected edges without perturbing coverage or depth.
struct UnfoldMaterial {
  const Sampler& image;
  float scale = 1;
  float perspective = 0;

  UnfoldMaterial(const Sampler& sampler, float ms) : image(sampler) {
    const float t = unfoldProgress(ms);
    const float yaw = t * pi * .5f;
    const float hingeDepth = 15 - 5 * t;
    const float dz = 5 * std::cos(yaw);
    constexpr float halfGrid = Scene::extent * .5f * 256;
    const float step = (hingeDepth - dz) * std::tan(Scene::halfFov) / halfGrid;
    const float x = 5 * std::sin(yaw);
    const float snapped = std::round(x / step) * step;
    if (snapped == 0) return;
    const float projectedScale = x / snapped;
    // A correction smaller than one step on the half-page raster only adds rounding noise.
    if (std::abs(projectedScale - 1) * halfGrid < 1) return;
    scale = projectedScale;
    perspective = (scale - 1) * dz / hingeDepth;
  }

  Color operator()(const Face& f, float u, float v) const {
    // Only the incoming page has unit gain once the hinge opens.
    if (f.gain == 1) {
      if (scale != 1) {
        const float factor = 1 / (1 + std::abs(2 * u - 1) * perspective);
        u = .5f + (u - .5f) * scale * factor;
        v = .5f + (v - .5f) * factor;
      }
      return Scene::sample(image, f.pixels, u * image.width, v * image.height);
    }
    // Filter the outgoing page before dimming, with a single final color rounding.
    auto color = Scene::sampleLinear(image, f.pixels, u * image.width, v * image.height);
    for (unsigned k = 0; k < 3; ++k) color[k] *= f.gain;
    return color;
  }
};

inline Scene card(Pixels a, Pixels b, float ms) {
  const float t = progress(ms, 0, 2000);
  const float k = 2 * std::min(t, 1 - t);
  const float angle = .5f * pi * (1 + std::copysign(std::sqrt(1 - k * k), t - .5f));
  const float camera =
      ms <= 1000 ? sine(progress(ms, 0, 1000)) : 1 - sine(progress(ms, 1000, 1000));
  Scene scene(Vec{0, 0, 10} + Vec{3, -2, -2} * camera, true);
  for (int i = 0; i < 2; i++) {
    const float angleY = angle - i * pi;
    const auto center = Vec{5, 0, -.01f * i} - X.yaw(angleY) * 5;
    scene.box(i ? b : a, center, X.yaw(angleY) * 5, Y * 5, Z.yaw(angleY) * .0005f);
  }
  return scene;
}
inline Scene open(Pixels a, Pixels b, float ms) {
  float phase = sine(progress(ms, 0, 1000));
  float camZ = ms <= 1000 ? 15 + 5 * phase : 20 - 15 * sine(progress(ms, 1000, 1000));
  Scene scene({0, 0, camZ}, true);
  float angle = -phase * pi * .5f;
  for (float sign : {1.f, -1.f}) scene.box(a, Y * (sign * 5), X * 5, Y * .005f, Z * 5);
  for (float sign : {1.f, -1.f}) scene.box(a, X * (sign * 5), X * .005f, Y * 5, Z * 5);
  scene.box(b, Z * -5, X * 5, Y * 5, Z * .005f);
  auto dy = Y.pitch(angle) * 5;
  scene.box(a, Vec{0, -5, 5} + dy, X * 5, dy, Z.pitch(angle) * .005f);
  return scene;
}

inline Scene tumble(Pixels a, Pixels b, float ms) {
  Scene scene({0, 0, 15}, false, true);
  const float first = progress(ms, 0, 600);
  const float second = ms <= 600 ? 0 : 1 - progress(ms, 600, 700);
  const float t = ms <= 600 ? 0 : 1 - second * second;
  const float pitch = (30 * first * first + 60 * t) * pi / 180;
  const float yaw = (55 * first * first + 35 * t) * pi / 180;
  scene.add(b, {0, 0, -30}, X * 22.5f, Y * 22.5f);
  for (int i = 3; i >= 0; --i) {
    const float angle = pitch + i * pi * .5f;
    scene.add(a, Z.pitch(angle).yaw(yaw) * 5 + Z * (10 * t), X.yaw(yaw) * 5,
              Y.pitch(angle).yaw(yaw) * 5, 1, 0, 1, true);
  }

  return scene;
}
}  // namespace qcut::transitions::depth

namespace qcut::transitions {
class DepthEffect {
  Sampler image_;
  using Builder = depth::Scene (*)(Pixels, Pixels, float);
  Builder build_;
  AEInputs inputs_;
#ifdef QCUT_METAL_BOX
  depth::BoxRaster raster_;
  depth::OrbitTrack<depth::cardView> card_;
#endif
  std::vector<std::uint8_t> surface_;

  static Builder lookup(std::string_view id) {
    if (id == "book-unfold") return depth::unfold;
    if (id == "card-push") return depth::card;
    if (id == "square-tumble") return depth::tumble;
    if (id == "box-open") return depth::open;
    return nullptr;
  }

 public:
  DepthEffect(std::size_t w, std::size_t h, std::string_view id,
              [[maybe_unused]] std::size_t intervals = 0)
      : image_(w, h), build_(lookup(id))
#ifdef QCUT_METAL_BOX
      , card_(intervals)
#endif
  {
    if (!build_) throw std::invalid_argument("Unsupported depth effect");
  }
  static bool supports(std::string_view id) { return lookup(id) != nullptr; }

  void render(Pixels a, Pixels b, Output out, double p) {
    if (ae::copyEndpoint(image_, a, b, out, p)) return;
    const bool opaque = inputs_.prepare(a, b);
#ifdef QCUT_METAL_BOX
    const auto tick = std::round(p * 1e6);
    if (build_ == depth::open && opaque) {
      const auto panels = depth::openBoxes(tick * .002);
      if (raster_.render(image_, a, b, out, panels, depth::BoxRaster::Material::TileGrid)) return;
    }
    if (build_ == depth::card && opaque) {
      const auto cards = depth::cardBoxes(card_.at(p), tick * .002);
      if (raster_.render(image_, a, b, out, cards, depth::BoxRaster::Material::Cards)) return;
    }
    if (build_ == depth::tumble && opaque) {
      const auto planes = depth::tumblePlanes(tick * .0015);
      if (raster_.render(image_, a, b, out, planes, depth::BoxRaster::Material::Tumble)) return;
    }
    if (build_ == depth::unfold && opaque) {
      const double time = std::round(p * 1e6) / 1e6 * 2000;
      const auto pages = depth::unfoldBoxes(time);
      if (raster_.render(image_, a, b, out, pages, depth::BoxRaster::Material::Pages)) return;
    }
#endif
    // The two-second scenes match a one-microsecond offset, visible at the card's circular
    // midpoint.
    const float ms = build_ == depth::tumble ? 1500 * timeProgress(p)
                                             : std::max(0., std::round(p * 1e6) - 1) * .002;
    auto scene = build_(a, b, ms);
    scene.useProjectedOutput();
    if (build_ == depth::unfold)
      return scene.draw(image_, out, surface_, opaque, depth::UnfoldMaterial(image_, ms));
    scene.draw(image_, out, surface_, opaque);
  }
};
}  // namespace qcut::transitions
