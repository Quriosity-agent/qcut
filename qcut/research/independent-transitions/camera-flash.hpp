#pragma once

#include "camera-clock.hpp"
#include "camera-scatter-stream.hpp"
#include "camera-plate-axes.hpp"
#include "camera-scenes.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::camera {
// Brightness and motion both update grain time. A stalled registration can
// suppress one or both callbacks until the sampled time reaches its start.
class GrainTrack {
  std::vector<std::size_t> prefix_;

 public:
  void prepare(std::size_t frames, const TweenClock& clock) {
    prefix_.clear();
    if (clock.startMs(3) <= 2) return;
    prefix_.resize(frames);
    for (std::size_t i = 1; i < frames; ++i) {
      const double t = std::round(double(i) / frames * 1e6) * .002;
      const bool flash = clock.elapsed(t, 200, 100, 3, 0) >= 0;
      const bool motion = clock.elapsed(t, 400, 1600, 0, 3) >= 0;
      prefix_[i] = prefix_[i - 1] + flash + motion;
    }
  }

  std::size_t countThrough(std::size_t frame) const {
    return prefix_.empty() ? 2 * frame : prefix_.at(frame);
  }
};

struct FlashExposure {
  float gain, time, grain, scratches;
};

inline FlashExposure flashExposure(double ms, float time, const TweenClock& clock = {}) {
  const double pulse = ms <= 310 ? clock.phase(ms, 200, 100, 3, 0)
                                : 1 - clock.phase(ms, 300, 100, 2, 1);
  const double film = clock.phase(ms, 200, 200, 4, 2);
  return {float(1 + 2 * std::pow(pulse, 5)), time, float(.8 * film), float(.6 * film)};
}

inline double flashEase(double t) {
  if (t < .5) return 16 * std::pow(t, 5);
  return 1 - 16 * std::pow(1 - t, 5);
}

inline auto flashBoxes(double ms, FlashExposure exposure, const TweenClock& clock = {}) {
  const double fall = flashEase(clock.phase(ms, 400, 1600, 0, 3));
  const double roll = flashEase(clock.phase(ms, 400, 1600, 1, 4)) * std::numbers::pi / 4;
  const auto axes = keyedPlateAxes(2 * roll, 0, roll);
  const depth::BoxView view{{0, 0, 10}};
  const auto back = view.project({0, 0, -20}, {X * 30, Y * 30, Z * .001f});
  auto front = view.project({0, float(-40 * fall), float(-5 * fall)}, axes);
  front.uv = {exposure.gain, exposure.time, exposure.grain, exposure.scratches};
  return std::array{back, front};
}

inline float filmNoise(float u, float v) {
  const float wave = std::sin(u * 12.9898f + v * 78.233f) * 43758.5453f;
  return wave - std::floor(wave);
}

inline void expose(const Scene& scene, const Sampler& image, std::vector<std::uint8_t>& surface,
                   Output out, bool opaque, FlashExposure exposure) {
  scene.draw(image, out, surface, opaque, [&](const depth::Face& f, float u, float v) {
    const float x = u * image.width, y = v * image.height;
    if (f.gain == 0) return Scene::sample(image, f.pixels, x, y);
    auto c = rgba8::texel(Scene::sampleLinear(image, f.pixels, x, y));
    const float grain = filmNoise(u * exposure.time, (1 - v) * exposure.time);
    const bool scratch = filmNoise(u * 20, exposure.time * .1f) >= .998f;
    const float add = 255 * (.15f * grain * exposure.grain +
                             (scratch ? .3f * exposure.scratches : 0));
    for (int i = 0; i < 3; ++i) c[i] = std::min(255.f, c[i] * exposure.gain + add);
    return c;
  });
}
}  // namespace qcut::transitions::camera
