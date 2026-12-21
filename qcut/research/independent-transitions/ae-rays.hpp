#pragma once

#include "ae-gaussian.hpp"
#include "ae-keyframes.hpp"
#include "ae-blend.hpp"
#include "ae-inputs.hpp"

namespace qcut::transitions {

class LightRays {
  using Frame = std::vector<std::uint8_t>;
  AEInputs inputs_;
  Sampler full_, half_;
  Frame merged_, base_, light_, tmp_, reduced_;

  struct State {
    float x, y, gain, blur, softness;
    static State at(double t) {
      using namespace ae;
      constexpr Easing ease{.166666667, .166666667, .833333333, .833333333};
      static const Track<1> intensity{{0, .125, {0}, {5.4}, ease},
                                      {.125, .75, {5.4}, {5.185714}, ease},
                                      {.75, 1, {5.185714}, {10}, ease},
                                      {1, 1.25, {10}, {0}, ease}};
      static const Track<1> softness{{.125, .25, {27}, {64.818182}, ease},
                                     {.25, 1, {64.818182}, {92}, ease}};
      static const Track<1> motion{{0, .875, {0}, {160}, ease}, {.875, 1.375, {160}, {0}, ease}};
      static const Track<2> center{
          {.125, .25, {.0344827586, .658620690}, {.124137931, .844827586}, ease},
          {.25, .5, {.124137931, .844827586}, {.417241379, .920689655}, ease},
          {.5, 1, {.417241379, .920689655}, {.803448276, .886206897}, ease}};
      const auto p = center.at(t).value();
      const float strength = intensity.at(t)->front() * (1 - softness.at(t)->front() / 120);
      return {float(p[0]), float(p[1]), strength, float(motion.at(t)->front()),
              float(softness.at(t)->front())};
    }
  };

  // The sixteen contraction steps depend only on projected radius. A compressed
  // coordinate keeps the lookup finite near the projection singularity.
  static float attenuation(float radius) {
    static const auto table = [] {
      std::array<float, 16385> weights{};
      constexpr float power = 47 * .0059375f;
      for (int i = 0; i < 16384; ++i) {
        const float r = float(i) / (16384 - i);
        float gain = 1;
        for (int j = 0; j < 16; ++j)
          gain *= std::pow(1 + std::pow(2 * r * gain, 1.2f), -power * power * power);
        weights[i] = gain;
      }
      return weights;
    }();
    const float x = 16384 - 16384 / (1 + radius);
    const int lo = std::clamp(int(x), 0, 16383);
    return std::lerp(table[lo], table[lo + 1], x - lo);
  }

  void illuminate(Pixels src, State state) {
    const float aspect = float(full_.width) / full_.height;
    const float cy = 1 - state.y;
    const float warp = 432.5f * std::pow(1 - state.softness / 100, 5.f);
    ae::parallelPass(half_, light_, [&](float x, float y, std::size_t) {
      const float u = x / half_.width - state.x, v = y / half_.height - cy;
      const float distance = std::sqrt(u * u * aspect * aspect + v * v);
      const float d2 = distance * distance / (.57f * .57f);
      const float divisor = 1 + d2 * (.849f + d2 * (.269f - .128f * d2));
      if (divisor == 0) return Color{};
      const float projection = warp / divisor;
      const float norm = std::sqrt(u * u * aspect * aspect * aspect * aspect + v * v);
      const float scale = projection * attenuation(norm * std::abs(projection));
      const float s = state.x + scale * u * aspect, t = cy + scale * v;
      if (s < 0 || t < 0 || s > 1 || t > 1) return Color{};
      auto c = full_.sample(src, s, t);
      const float intensity = state.gain * .173f / (.0865f + distance);
      for (float& k : c) k *= intensity;
      return c;
    });
  }

  void diffuse(Pixels src, Output dst, bool vertical) {
    const float step = std::min(half_.width, half_.height) / 720.f;
    static const auto linear = [] {
      std::array<float, 256> values;
      for (int j = 0; j < 256; ++j) values[j] = std::pow(j / 255.f, 2.2f);
      return values;
    }();
    const int stride = vertical ? int(half_.width) * 4 : 4;
    const int length = int(vertical ? half_.height : half_.width);
    // Merge bilinear taps onto the pixel grid before the two separable passes.
    std::vector<float> weights(int(97 * step) + 2);
    float sum = 0;
    for (int j = -97; j <= 97; ++j) {
      const float x = 3.75f * j / 97;
      const float weight = std::exp(-.5f * x * x);
      sum += weight;
      const float d = std::abs(j) * step;
      const float frac = d - int(d);
      weights[int(d)] += weight * (1 - frac);
      weights[int(d) + 1] += weight * frac;
    }
    ae::parallelPass(half_, dst, [&](float x, float y, std::size_t index) {
      const int pos = int(vertical ? y : x);
      Color c{};
      for (int j = 0; j < int(weights.size()); ++j) {
        const auto left = index - std::min(j, pos) * stride;
        const auto right = index + std::min(j, length - 1 - pos) * stride;
        for (int k = 0; k < 4; ++k)
          c[k] += weights[j] * (linear[src[left + k]] + linear[src[right + k]]);
      }
      for (float& k : c) k = 255 * std::pow(k / (2 * sum), 1 / 2.2f);
      return c;
    });
  }

 public:
  LightRays(std::size_t w, std::size_t h)
      : full_(w, h),
        half_(std::max<std::size_t>(1, w / 2), std::max<std::size_t>(1, h / 2)),
        merged_(w * h * 4),
        base_(w * h * 4),
        light_(half_.width * half_.height * 4),
        tmp_(light_.size()) {}

  void render(Pixels a, Pixels b, Output out, double p) {
    if (ae::copyEndpoint(full_, a, b, out, p)) return;
    const double t = std::round(p * 1e6) * .0000015;
    const State state = State::at(t);
    const bool opaque = inputs_.prepare(a, b);
    const bool first = t <= .9375;
    Pixels src = first ? a : b;
    // The incoming clip stays underneath the outgoing layer until the cut.
    if (first && !opaque) {
      ae::parallelPass(full_, merged_, [&](float, float, std::size_t i) {
        return ae::normal(readColor(b, i), readColor(a, i));
      });
      src = merged_;
    }
    if (state.gain > 0) {
      illuminate(src, state);
      diffuse(light_, tmp_, false);
      diffuse(tmp_, light_, true);
      ae::parallelPass(full_, base_, [&](float x, float y, std::size_t i) {
        auto c = half_.sample(light_, x / full_.width, y / full_.height);
        for (int k = 0; k < 4; ++k) c[k] += src[i + k];
        return c;
      });
      src = base_;
    }
    ae::GaussianBlur blur(full_, state.blur, true);
    reduced_.resize(blur.size.width * blur.size.height * 4);
    blur.filter(full_, src, out, reduced_, {}, state.blur, 1, .27741935f, 0, false, false,
                -8 * .017453293f);
  }
};
}  // namespace qcut::transitions
