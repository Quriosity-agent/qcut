#pragma once
#include "camera-scenes.hpp"
#include "noise-sine.hpp"

namespace qcut::transitions::camera {
inline float lightningNoise(float x, float y) {
  // The lightning coordinates span [-50, 7.1] and [-5 pi, 5 pi].
  const int i = std::clamp(int(std::floor(x)), -51, 11);
  const int j = std::clamp(int(std::floor(y)), -16, 16);
  x = smoothStep(0, 1, x - i);
  y = smoothStep(0, 1, y - j);
  // A single batch keeps sine precision consistent across camera poses.
  static const auto grid = [] {
    std::array<float, 64 * 34> g{};
    for (int j = -16; j < 18; ++j)
      for (int i = -51; i < 13; ++i)
        g[(j + 16) * 64 + i + 51] = std::fma(float(j), 78.233f, i * 12.9898f);
    noiseSine(g);
    for (auto& a : g) {
      a *= 43758.5453123f;
      a -= std::floor(a);
    }
    return g;
  }();
  auto val = [](int a, int b) { return grid[(b + 16) * 64 + a + 51]; };
  return std::lerp(std::lerp(val(i, j), val(i + 1, j), x),
                   std::lerp(val(i, j + 1), val(i + 1, j + 1), x), y);
}

inline Color lightning(Color a, Color b, float u, float v, float radius, float time,
                       float amplitude) {
  const float x = u - .5f, y = .5f - v;
  const float distance = std::sqrt(x * x + y * y);
  const float d = distance - radius;
  const float matte = smoothStep(-.1f, 0, d);
  auto c = mixColor(b, a, matte);
  if (d > -.15f && d < 0) {
    const float n = lightningNoise(distance * 10 - 5 * time, std::atan2(y, x) * 5);
    const float gain = (1 - matte) * (1 - smoothStep(0, .05f, std::abs(d + n * .1f))) * amplitude;
    for (unsigned i = 0; i < 3; i++) c[i] = std::clamp(c[i] + (.6f + .2f * i) * gain, 0.f, 255.f);
  }
  return c;
}
}  // namespace qcut::transitions::camera

namespace qcut::transitions {
class CameraEffect {
  enum Mode {
    Spring,
    Steps,
    Pivot,
    Roll,
    Orbit,
    Fly,
    Slices,
    Shutters,
    Blinds,
    Voxel,
    Crane,
    Mosaic,
    Invalid
  };
  Sampler image_;
  Mode mode_;
  AEInputs inputs_;
  std::vector<std::uint8_t> surface_;
  static Mode lookup(std::string_view id) {
    if (id == "camera-spring") return Spring;
    if (id == "camera-steps") return Steps;
    if (id == "camera-pivot") return Pivot;
    if (id == "camera-roll") return Roll;
    if (id == "camera-orbit") return Orbit;
    if (id == "camera-fly") return Fly;
    if (id == "camera-slices") return Slices;
    if (id == "camera-shutters") return Shutters;
    if (id == "camera-blinds") return Blinds;
    if (id == "camera-voxel") return Voxel;
    if (id == "camera-crane") return Crane;
    if (id == "dissolving-cubes") return Mosaic;
    return Invalid;
  }

  depth::Scene build(Pixels a, Pixels b, double tick) const {
    const float ms = tick * .002;
    switch (mode_) {
      case Spring:
        return camera::spring(a, b, ms);
      case Steps:
        return camera::steps(a, b, ms);
      case Pivot:
        return camera::pivot(a, tick * .0008);
      case Roll:
        return camera::roll(a, ms);
      case Orbit:
        return camera::orbit(a, tick / 1e6 * 2000);
      case Fly:
        // Converting progress to float moves some exact 10 ms seeks across the hold.
        return camera::fly(a, tick / 1e6 * 3000);
      case Slices:
        return camera::slices(a, b, tick * .006);
      case Shutters:
        return camera::shutters(a, ms);
      case Blinds:
        return camera::blinds(a, ms);
      case Voxel:
        return camera::voxel(a, ms);
      case Mosaic:
        return camera::mosaic(a, b, tick * .002);
      case Crane:
        return camera::crane(a, tick * .0018);
      default:
        throw std::invalid_argument("Unsupported camera effect");
    }
  }

 public:
  CameraEffect(std::size_t w, std::size_t h, std::string_view id)
      : image_(w, h), mode_(lookup(id)) {
    if (mode_ == Invalid) throw std::invalid_argument("Unsupported camera effect");
  }
  static bool supports(std::string_view id) { return lookup(id) != Invalid; }

  void render(Pixels a, Pixels b, Output out, double p) {
    if (ae::copyEndpoint(image_, a, b, out, p)) return;
    const bool opaque = inputs_.prepare(a, b);
    const double tick = std::round(p * 1e6);
    const float ms = tick * .002;
    auto scene = build(a, b, tick);
    if (mode_ == Spring || mode_ == Slices) return scene.draw(image_, out, surface_, opaque);
    // Five columns of ten cubes precede the wipe at the 500 ms delay.
    const float wipe = depth::sine(camera::ranked(ms, 500, 1000, 50));
    const float threshold = (1 - depth::sine(depth::progress(ms, 600, 800))) * 1.914f;
    const float radius = 1.5f * camera::quad(depth::progress(ms, 200, 1600));
    const float time = ms * .005f;
    const float amplitude = std::sin(time * 20) * 255;
    auto sample = [&](Pixels src, float u, float v) {
      return depth::Scene::sample(image_, src, u * image_.width, v * image_.height);
    };
    // The folded panels are open on both sides, even with opaque input.
    scene.draw(image_, out, surface_, mode_ != Crane && opaque,
               [&](const depth::Face& f, float u, float v) {
                 if (mode_ == Orbit) return sample(v <= wipe ? b : a, u, v);
                 if (mode_ == Steps || mode_ == Mosaic) {
                   auto c = sample(f.pixels, u, v);
                   for (auto& k : c) k *= f.gain;
                   return c;
                 }
                 const auto left = sample(a, u, v);
                 const auto right = sample(b, u, v);
                 if (mode_ == Roll)
                   return camera::lightning(left, right, u, v, radius, time, amplitude);
                 float amount = f.gain;
                 if (mode_ == Voxel)
                   amount = smoothStep(threshold - .5f, threshold,
                                       (1 + 2 * (u - f.offset - v + f.row)) * .707f);
                 return mixColor(left, right, amount);
               });
  }
};
}  // namespace qcut::transitions
