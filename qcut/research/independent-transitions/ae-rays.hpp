#pragma once

#include "ae-blend.hpp"
#include "ae-gaussian.hpp"
#include "ae-inputs.hpp"
#include "ae-keyframes.hpp"
#include "ae-layers.hpp"
#include "sampling-rgba8.hpp"
#include "sampling.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <vector>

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
    return std::fma(x - lo, table[lo + 1] - table[lo], table[lo]);
  }

  // Texel position in steps of 1/256, edge texels repeated. The texture unit scales the
  // coordinate in single precision and rounds half a step up, not to even.
  static int address(float at, std::size_t extent) {
    return std::clamp(int(std::round(at * extent * 256)) - 128, 0, int(extent - 1) * 256);
  }

  // A filtered sample keeps 1/16 byte before the shader sees it as a normalized float.
  static float filtered(int weighted) { return ((weighted + 2048) >> 12) / (255.f * 16); }

  static Color fetch(const Sampler& image, Pixels src, float u, float v) {
    const int x = address(u, image.width), y = address(v, image.height), s = x & 255, t = y & 255;
    const std::size_t right = s ? 4 : 0, down = t ? image.width * 4 : 0;
    const auto* texel = src.data() + ((y >> 8) * image.width + (x >> 8)) * 4;
    Color color;
    for (int c = 0; c < 4; ++c, ++texel)
      color[c] = filtered((texel[0] * (256 - s) + texel[right] * s) * (256 - t) +
                          (texel[down] * (256 - s) + texel[down + right] * s) * t);
    return color;
  }

  // Every pass ends in an RGBA8 target.
  static Color store(Color color) {
    for (float& c : color) c = rgba8::toByte(c);
    return color;
  }

  void illuminate(Pixels src, State state) {
    const float aspect = float(full_.width) / full_.height;
    const float cy = 1 - state.y;
    const float warp = 432.5f * std::pow(1 - state.softness / 100, 5.f);
    ae::parallelPass(half_, light_, [&](float x, float y, std::size_t) {
      const float u = x / half_.width - state.x, v = y / half_.height - cy;
      const float distance = std::sqrt(std::fma(u * u * aspect, aspect, v * v));
      const float d2 = distance * distance / (.57f * .57f);
      const float divisor = std::fma(d2, std::fma(d2, std::fma(d2, -.128f, .269f), .849f), 1.f);
      if (divisor == 0) return Color{};
      const float projection = warp / divisor;
      const float norm = std::sqrt(std::fma(u * u * aspect * aspect * aspect, aspect, v * v));
      const float scale = projection * attenuation(norm * std::abs(projection));
      const float s = std::fma(scale * u, aspect, state.x), t = std::fma(scale, v, cy);
      if (s < 0 || t < 0 || s > 1 || t > 1) return Color{};
      auto c = fetch(full_, src, s, t);
      const float intensity = state.gain * .173f / (.0865f + distance);
      for (float& k : c) k *= intensity;
      return store(c);
    });
  }

  // The shader decodes samples that the texture unit has already filtered as encoded bytes.
  // Merging taps after decoding brightens every edge, so only taps with the same subtexel
  // fraction share their samples.
  void diffuse(Pixels src, Output dst, bool vertical) {
    static const auto linear = [] {
      std::array<float, 255 * 16 + 1> values;
      for (std::size_t j = 0; j < values.size(); ++j) values[j] = std::pow(j / (255.f * 16), 2.2f);
      return values;
    }();
    struct Tap { int at; float weight; };
    std::array<Tap, 195> taps;
    const float step = std::min(half_.width, half_.height) / 720.f;
    float sum = 0;
    for (int j = -97; j <= 97; ++j) {
      const float x = 3.75f * j / 97;
      taps[j + 97] = {int(std::round(j * step * 256)), std::exp(-.5f * x * x)};
      sum += taps[j + 97].weight;
    }
    std::ranges::stable_sort(taps, {}, [](Tap tap) { return tap.at & 255; });

    const Sampler lines(vertical ? half_.height : half_.width, vertical ? half_.width : half_.height);
    const std::size_t next = vertical ? half_.width * 4 : 4, line = vertical ? 4 : half_.width * 4;
    const std::size_t pad = std::size_t(97 * step) + 2, count = lines.width * 4;
    ae::parallelRows<4096>(lines, [&](std::size_t begin, std::size_t end) {
      std::vector<std::uint16_t> texels(count + (2 * pad + 1) * 4), encoded(count + 2 * pad * 4);
      std::vector<float> samples(encoded.size()), light(count);
      for (std::size_t row = begin; row < end; ++row) {
        for (std::size_t i = 0; i < texels.size(); ++i)
          texels[i] = src[row * line + (std::clamp(i / 4, pad, pad + lines.width - 1) - pad) * next + i % 4];
        std::ranges::fill(light, 0.f);
        int fraction = -1;
        for (const Tap tap : taps) {
          if (fraction != (tap.at & 255)) {
            fraction = tap.at & 255;
            for (std::size_t i = 0; i < encoded.size(); ++i)
              encoded[i] = std::uint16_t(texels[i] * (256 - fraction) + texels[i + 4] * fraction + 8) >> 4;
            for (std::size_t i = 0; i < encoded.size(); ++i) samples[i] = linear[encoded[i]];
          }
          const float* from = samples.data() + (int(pad) + (tap.at >> 8)) * 4;
          for (std::size_t i = 0; i < count; ++i) light[i] = std::fma(from[i], tap.weight, light[i]);
        }
        for (std::size_t i = 0; i < count; ++i)
          dst[row * line + i / 4 * next + i % 4] =
              std::uint8_t(rgba8::toByte(std::pow(light[i] / sum, 1 / 2.2f)));
      }
    });
  }

  // A directional blur in one draw: every output pixel taps the reduced texture itself, and
  // only the normalized sum is stored. Taps outside the texture are dropped.
  void streak(Pixels src, Output out, float amount) {
    const Sampler size = ae::GaussianBlur(full_, amount, true).size;
    reduced_.resize(size.width * size.height * 4);
    ae::parallelPass(size, reduced_, [&](float x, float y, std::size_t) {
      return store(fetch(full_, src, x / size.width, y / size.height));
    });
    constexpr float quality = .27741935f, direction = -8 * .017453293f;
    const float base = ae::GaussianBlur::radiusFor(full_, 1000);
    const float radius = ae::GaussianBlur::radiusFor(full_, amount) / base;
    const float samples = ae::GaussianBlur::directionalSamples(amount) * std::pow(10.f, 2 * quality - 1);
    const float ux = base * std::cos(direction) / full_.width, uy = base * std::sin(direction) / full_.height;
    struct Tap { float x, y, weight; };
    std::vector<Tap> taps{{0, 0, 1}};
    for (int j = 1; j <= samples; ++j) {
      const float t = j / samples, weight = std::exp(-4.5f * t * t * std::fma(ux, ux, uy * uy));
      for (int sign : {-1, 1}) taps.push_back({sign * t * radius * ux, sign * t * radius * uy, weight});
    }
    const auto inside = [](float at) { return at >= 0 && at <= 1; };
    std::vector<int> columns;  // The address for every tap and output column, -1 outside.
    for (const Tap tap : taps) {
      for (std::size_t x = 0; x < full_.width; ++x) {
        const float u = (x + .5f) / full_.width + tap.x;
        columns.push_back(inside(u) ? address(u, size.width) : -1);
      }
    }
    ae::parallelRows<4096>(full_, [&](std::size_t begin, std::size_t end) {
      const std::size_t stride = size.width * 4;
      std::vector<int> line(stride + 4);  // A spare texel follows the last one.
      std::vector<float> color(full_.width * 4), total(full_.width);
      for (std::size_t row = begin; row < end; ++row) {
        std::ranges::fill(color, 0.f);
        std::ranges::fill(total, 0.f);
        for (std::size_t j = 0; j < taps.size(); ++j) {
          const float v = (row + .5f) / full_.height + taps[j].y, weight = taps[j].weight;
          if (!inside(v)) continue;
          const int at = address(v, size.height), t = at & 255;
          const auto* near = reduced_.data() + (at >> 8) * stride;
          const auto* far = t ? near + stride : near;
          for (std::size_t i = 0; i < stride; ++i) line[i] = near[i] * (256 - t) + far[i] * t;
          const int* column = &columns[j * full_.width];
          for (std::size_t x = 0; x < full_.width; ++x) {
            if (column[x] < 0) continue;
            const int s = column[x] & 255;
            const int* texel = &line[(column[x] >> 8) * 4];
            for (int c = 0; c < 4; ++c) {
              float& channel = color[x * 4 + c];
              channel = std::fma(filtered(texel[c] * (256 - s) + texel[c + 4] * s), weight, channel);
            }
            total[x] += weight;
          }
        }
        for (std::size_t i = 0; i < color.size(); ++i)
          out[row * color.size() + i] = std::uint8_t(rgba8::toByte(color[i] / total[i / 4]));
      }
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
        auto c = fetch(half_, light_, x / full_.width, y / full_.height);
        for (int k = 0; k < 4; ++k) c[k] += src[i + k] / 255.f;
        return store(c);
      });
      src = base_;
    }
    streak(src, out, state.blur);
  }
};
}  // namespace qcut::transitions
