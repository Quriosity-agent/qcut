#pragma once

#include "ae-blur.hpp"
#include "ae-graph-motion.hpp"
#include "ae-inputs.hpp"
#include "ae-keyframes.hpp"
#include "ae-layers.hpp"
#include "ae-raster.hpp"
#include "ae-transform.hpp"
#include "ae-turbulence.hpp"
#include "sampling-rgba8.hpp"
#include "sampling.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <vector>

namespace qcut::transitions {

namespace strong_rays {

// The exporter's passes run on normalized floats between RGBA8 textures. A Metal probe shows:
// coordinates snap to 1/256 texel (ties up), filtered values keep 1/16 byte and arrive as the
// nearest float, and the target stores floor(255 v + .5) without another rounding. Half bytes
// are common here, so byte arithmetic resolves many of them to the wrong side.
inline Color fetch(const Sampler& image, Pixels source, ae::UV uv, bool upward = false) {
  const auto snap = [](float texel) { return std::floor(texel * 256 + .5f) / 256; };
  const float x = snap(uv.u * image.width), y = snap(uv.v * image.height);
  auto color = rgba8::texel(image.sampleXY(source, x, upward ? image.height - y : y));
  for (auto& channel : color) channel /= 255;
  return color;
}

inline Color read(Pixels source, std::size_t i) {
  auto color = readColor(source, i);
  for (auto& channel : color) channel /= 255;
  return color;
}

inline Color stored(Color color) {
  for (auto& v : color) v = std::floor(255. * std::clamp(v, 0.f, 1.f) + .5);
  return color;
}

// The exporter's bisection moves the upper bound when the curve hits the time exactly.
inline float valueAt(const ae::Track<1>& track, double t) {
  const auto keys = track.segments();
  for (const auto& key : keys) {
    if (t < key.start) return key.from[0];
    if (t >= key.end) continue;
    const auto& ease = key.easing;
    const double fraction = (t - key.start) / (key.end - key.start);
    double lo = 0, hi = 1;
    for (int bit = 0; bit < 10; ++bit) {
      const double mid = (lo + hi) * .5;
      (ae::cubic(0, ease.x1, ease.x2, 1, mid) < fraction ? lo : hi) = mid;
    }
    const double p = ae::cubic(0, ease.y1, ease.y2, 1, (lo + hi) * .5);
    return std::fma(key.from[0], 1 - p, key.to[0] * p);
  }
  return keys.back().to[0];
}

// Turbulent displacement: five octaves of gradient noise on a quarter-size RGBA8 map. A pixel
// displaced to the picture border turns transparent on the last bit, so this follows the
// rounding of the compiled shader, checked against a Metal build of the same formula.
class Displacement {
  using Noise = ae::Turbulence;
  static constexpr int levels = 5;

  static Noise::Pair gradient(float i, float j, float frequency, float time) {
    const float phase = Noise::phaseSeed(i, j);
    // Inlined, the hash's sum regroups around the axis it is multiplied with; one ulp of that
    // product is visible in the angle.
    const auto noise = [&](float tick, int axis) {
      const float f = frequency + tick * 2;
      const std::array c{ae::fraction(f * i), ae::fraction(f * j)};
      const float bias = std::fma(c[1], c[0] + 15.434f, c[0] * (c[1] + 15.434f));
      const float sum = c[axis] + (bias + (c[1 - axis] + bias + .523f));
      return ae::fraction(std::fma(sum, c[axis] + bias, phase));
    };
    const float angle = time * .25f + phase, length = time * 2 + phase;
    const float a = std::floor(angle), b = std::floor(length);
    const float theta = rgba8::mix(noise(a, 0), 1 + noise(a + 1, 0), angle - a) * 6.28318f;
    const float r = .75f + .25f * rgba8::mix(noise(b, 1), noise(b + 1, 1), length - b);
    return {r * std::cos(theta), r * std::sin(theta)};
  }

  // The lattice nodes that the texels of one axis touch, in ascending order.
  struct Axis {
    std::vector<int> nodes, cells;
    std::vector<float> offsets;

    void add(float p) {
      const int left = int(std::floor(p));
      if (nodes.empty() || nodes.back() < left) nodes.push_back(left);
      if (nodes.back() == left) nodes.push_back(left + 1);
      cells.push_back(int(nodes.size()) - 2);
      offsets.push_back(p - left);
    }
  };

  struct Octave {
    Axis x, y;
    std::vector<std::array<Noise::Pair, 2>> field;

    // Each octave rotates by zero degrees about .5 in aspect-corrected units, then scales.
    // The angle does nothing, but both additions round. The shader folds scale and extent
    // into one factor for the lookup, while the next octave continues from the scaled value.
    static float node(float uv, int level, float aspect, float scale, float extent) {
      float p = std::fma(uv, 1.f / 3, -10.f);
      if (!level) return p * extent;
      for (;;) {
        const float centered = std::fma(p, aspect, -.5f), t = centered + .5f;
        if (!--level) return t * (scale * extent);
        p = t * scale;
      }
    }

    Octave(const Sampler& plane, const ae::RasterGrid& grid, int level, float time) {
      constexpr float scale = 100.f * (1.f / 56);
      const float side = std::min(plane.width, plane.height);
      const float aspect = float(plane.height) / plane.width, back = (1 / aspect) * scale;
      const float across = 720.f * plane.width / side * .01f;
      const float down = 720.f * plane.height / side * .01f;
      for (std::size_t i = 0; i < plane.width; ++i)
        x.add(node(grid.columns[i][0], level, 1, scale, across));
      for (std::size_t i = plane.height; i-- > 0;)
        y.add(node(grid.rows[i][0], level, aspect, back, down));
      const float first = std::fma(3.11f, .8031f, 34.532f);
      const float second = std::fma(10.71f, .8031f, 34.532f);
      field.reserve(x.nodes.size() * y.nodes.size());
      for (const int j : y.nodes)
        for (const int i : x.nodes)
          field.push_back({gradient(i, j, first, time), gradient(i, j, second, time)});
    }

    float sample(std::size_t column, std::size_t row, int axis) const {
      const float u = x.offsets[column], v = y.offsets[row];
      const auto* corner = &field[y.cells[row] * x.nodes.size() + x.cells[column]];
      const auto dot = [&](int i, int j) {
        const auto& g = corner[j * x.nodes.size() + i][axis];
        return std::fma(g[1], v - j, g[0] * (u - i));
      };
      const float across = smoothStep(0, 1, u), down = smoothStep(0, 1, v);
      return rgba8::mix(rgba8::mix(dot(0, 0), dot(1, 0), across),
                        rgba8::mix(dot(0, 1), dot(1, 1), across), down);
    }
  };

  std::vector<std::uint8_t> map_;

 public:
  void draw(const Sampler& image, Pixels source, Output out, float amount, float time) {
    if (amount == 0) {
      std::copy(source.begin(), source.end(), out.begin());
      return;
    }
    const Sampler plane(std::max(1.f, image.width * .25f), std::max(1.f, image.height * .25f));
    map_.resize(plane.width * plane.height * 4);
    const ae::RasterGrid grid(plane);
    std::vector<Octave> octaves;
    std::array<float, levels> gain{1};
    float sum = 0;
    for (int k = 0; k < levels; ++k) {
      gain[k] = std::pow(.6f, float(k));
      octaves.emplace_back(plane, grid, k, time);
      sum += gain[k];
    }
    ae::parallelPass(plane, map_, [&](float x, float y, std::size_t) {
      const std::size_t column = x, row = plane.height - y;
      Color pack;
      for (int axis = 0; axis < 2; ++axis) {
        float noise = 0;
        for (int k = 0; k < levels; ++k)
          noise = std::fma(gain[k], octaves[k].sample(column, row, axis), noise);
        // Each displacement occupies two bytes before upsampling.
        const float encoded = std::fma(noise / sum, .5f, .5f) * 255;
        pack[2 * axis] = std::floor(encoded) / 255;
        pack[2 * axis + 1] = ae::fraction(encoded);
      }
      return stored(pack);
    });
    const float reach = amount * 3 * std::min(image.width, image.height);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      const auto shift = fetch(plane, map_, {x / image.width, y / image.height});
      const float right = shift[0] + shift[1] / 255 - .5f, up = shift[2] + shift[3] / 255 - .5f;
      const ae::UV uv{std::fma(reach, right, x) / image.width,
                      std::fma(-reach, up, y) / image.height};
      // The far borders are exclusive: a pixel that lands exactly on 1 is transparent.
      const bool inside = uv.u >= 0 && uv.u < 1 && uv.v >= 0 && uv.v < 1;
      return inside ? stored(fetch(image, source, uv)) : Color{};
    });
  }
};

// A wrong last bit moves a pixel whose hash wraps by a whole sampling step.
inline float jitter(ae::UV seed) {
  const float x = ae::fraction(13.517f * seed.u), y = ae::fraction(13.517f * seed.v);
  const float bias = std::fma(y, x + 22.541f, x * (y + 22.541f));
  return ae::fraction(((x + bias) + (y + bias)) * (y + bias)) - .5f;
}

// This pass draws bottom-up: v starts at the lower edge, for the jitter as well as for the lookups.
inline void zoomBlur(const Sampler& image, const ae::RasterGrid& grid, Pixels source, Output out,
                     float amount) {
  const ae::MotionBlur blur{.zoomAmount = amount};
  if (!amount) return blur.draw(image, source, out);
#ifdef QCUT_METAL_AE_MOTION
  if (blur.metal(image, source, out)) return;
#endif
  ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
    const auto uv = grid.seed(std::size_t(x), std::size_t(y), false);
    const float dx = (uv.u - .5f) * amount, dy = (uv.v - .5f) * amount;
    const float distance = std::sqrt(std::fma(dx, dx, dy * dy));
    const float taps = std::min(128.f, std::fma(160.f, std::fma(.9f, distance, .1f), 5.f));
    const float offset = jitter(uv);
    auto total = fetch(image, source, uv, true);
    for (int i = 1; i <= taps; ++i) {
      const float step = (i - offset) / taps;
      const ae::UV tap{std::fma(-dx, step, uv.u), std::fma(-dy, step, uv.v)};
      ae::accumulate(total, fetch(image, source, tap, true));
    }
    const float weight = 1 / (1 + std::floor(taps));
    for (auto& channel : total) channel *= weight;
    return stored(total);
  });
}

class Glow {
  static constexpr int radius = 50, taps = radius * 4 / 5;
  static constexpr float threshold = .6f, resolution = .2f;
  std::vector<std::uint8_t> mask_, horizontal_, vertical_;
  std::array<float, 256> channel_;
  std::array<float, taps + 1> weights_{1};
  float sum_ = 1;

  static Color overClear(Color color) {
    // The additive target blends against clear with SRC_ALPHA for all four channels.
    const float alpha = color[3];
    for (auto& value : color) value = std::min(value, 1.f) * alpha;
    return stored(color);
  }

  void scatter(const Sampler& image, Pixels source, const Sampler& grid, Output out,
               bool vertical) const {
    const float delta =
        std::min(grid.width, grid.height) / (800.f * (vertical ? grid.height : grid.width));
    ae::parallelPass(grid, out, [&](float x, float y, std::size_t) {
      const float u = x / grid.width, v = y / grid.height;
      auto result = fetch(image, source, {u, v});
      for (int k = 1; k <= taps; ++k) {
        const float dx = vertical ? 0 : k * delta, dy = vertical ? k * delta : 0;
        const ae::UV a{u - dx, v - dy}, b{u + dx, v + dy};
        const auto left = a.inside() ? fetch(image, source, a) : Color{};
        const auto right = b.inside() ? fetch(image, source, b) : Color{};
        for (int c = 0; c < 4; ++c)
          result[c] = std::fma(weights_[k], left[c] + right[c], result[c]);
      }
      for (auto& value : result) value /= sum_;
      return stored(result);
    });
  }

 public:
  Glow() {
    for (std::size_t k = 0; k < channel_.size(); ++k) {
      const float value =
          smoothStep(threshold - .075f * threshold, threshold + .115f, k / 255.f);
      channel_[k] = 255 * std::pow(value, 1 / 2.2f);
    }
    constexpr float sigma = .4f * radius;
    for (int k = 1; k <= taps; ++k) {
      weights_[k] = std::exp(-.5f * (k * k) / (sigma * sigma));
      sum_ += 2 * weights_[k];
    }
  }

  void add(const Sampler& image, const ae::RasterGrid& raster, Pixels source, Output out,
           float strength) {
    if (strength == 0) {
      ae::parallelPass(image, out, [&](float, float, std::size_t i) {
        return overClear(read(source, i));
      });
      return;
    }
    mask_.resize(source.size());
    ae::parallelPass(image, mask_, [&](float, float, std::size_t i) {
      return Color{channel_[source[i]], channel_[source[i + 1]], channel_[source[i + 2]],
                   float(source[i + 3])};
    });
    const Sampler grid(std::max(1.f, image.width * resolution),
                       std::max(1.f, image.height * resolution));
    horizontal_.resize(grid.width * grid.height * 4);
    vertical_.resize(horizontal_.size());
    scatter(image, mask_, grid, horizontal_, false);
    scatter(grid, horizontal_, grid, vertical_, true);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      // This quad is split along the other diagonal: u runs from the right edge in the lower
      // triangle, except in the first 32-pixel tile. At 256 pixels every lookup is a snap tie.
      const std::size_t column = x, row = y;
      const float u = column < 32 ? raster.columns[column][0] : raster.seed(column, row, true).u;
      const float v = raster.rows[raster.rows.size() - 1 - row][0];
      const auto light = fetch(grid, vertical_, {u, v});
      const float gain = strength / std::max(1.f, light[3] * strength);
      auto result = read(source, i);
      for (int c = 0; c < 3; ++c) result[c] = std::fma(light[c], gain, result[c]);
      result[3] = std::fma(light[3] * gain, 1 - result[3], result[3]);
      return overClear(result);
    });
  }
};

// ae::normal with the order of its products written out.
inline Color over(Color base, Color layer, float opacity) {
  const float alpha = layer[3] * opacity, remaining = 1 - alpha / 255;
  const float cover = alpha < .00255f ? alpha / .00255f : 1;
  if (base[3] == 0) base = {};
  for (int c = 0; c < 3; ++c) layer[c] *= cover;
  for (int c = 0; c < 4; ++c) layer[c] = std::fma(layer[c], opacity, base[c] * remaining);
  return layer;
}

inline Color channelOffset(const Sampler& image, Pixels source, float x, float y, std::size_t i,
                           float amount) {
  const float u = x / image.width, v = y / image.height;
  const float dx = .2f * amount * (1 - u) * u, dy = .2f * amount * (1 - v) * v;
  const auto red = fetch(image, source, {u + dx, v - dy});
  const auto green = read(source, i);
  const auto blue = fetch(image, source, {u - dx, v + dy});
  return stored({red[0], green[1], blue[2], (red[3] + green[3] + blue[3]) * (1.f / 3)});
}

}  // namespace strong_rays

class StrongRays {
  Sampler image_;
  AEInputs inputs_;
  ae::RasterGrid raster_;
  strong_rays::Displacement displacement_;
  strong_rays::Glow glow_;
  std::vector<std::uint8_t> motion_, blur_, base_;

  struct Phase {
    float size, evolution, zoom, gain, offset, opacity;

    static Phase outgoing(double t) {
      using namespace ae;
      using strong_rays::valueAt;
      constexpr double end = .833333333, start = .166666667;
      static const Track<1> size{{.2, .5, {0}, {.5}, {.8, .00384, .2, .99616}},
                                 {.5, 1.5, {.5}, {1}, {.8, .0128, end, end}}};
      static const Track<1> evolution{{.2, 1.5, {0}, {4}, {.8, .002311111, end, end}}};
      static const Track<1> zoom{{.2, 1.5, {0}, {.75}, {.8, .005546667, end, end}}};
      static const Track<1> gain{{0, .2, {0}, {1}, {start, 0, .2, .872}},
                                 {.2, 1.5, {1}, {0}, {.8, -.832, end, end}}};
      static const Track<1> offset{{0, .2, {0}, {.5}, {start, 0, .2, .744}},
                                   {.2, 1.5, {.5}, {0}, {.8, -1.664, end, end}}};
      static const Track<1> opacity{{0, 1.5, {1}, {0}, {.8, -.0096, end, end}}};
      return {valueAt(size, t),   valueAt(evolution, t),
              valueAt(zoom, t),   valueAt(gain, t),
              valueAt(offset, t), valueAt(opacity, t)};
    }

    static Phase incoming(double t) {
      using namespace ae;
      using strong_rays::valueAt;
      constexpr Easing ease{.166666667, 0, .833333333, .833333333};
      static const Track<1> size{{0, 1, {1}, {.5}, {.166666667, 0, .833333333, 1}},
                                 {1, 1.3, {.5}, {0}, ease}};
      static const Track<1> gain{
          {0, 1.3, {0}, {1}, ease},
          {1.3, 1.5, {1}, {0}, {.166666667, .166666667, .833333333, .833333333}}};
      static const Track<1> opacity{{0, 1.5, {0}, {1}, ease}};
      const float strength = valueAt(gain, t);
      const float move = t < 1.3 ? 1 - strength : 0;
      return {valueAt(size, t),   4 * move, .75f * move, strength, .5f * strength,
              valueAt(opacity, t)};
    }
  };

  void layer(Pixels source, Output out, Phase state, bool incoming) {
    displacement_.draw(image_, source, motion_, state.size, state.evolution);
    strong_rays::zoomBlur(image_, raster_, motion_, blur_, state.zoom);
    glow_.add(image_, raster_, blur_, motion_, state.gain);
    const float offset = std::min(1.f, state.offset);
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t i) {
      auto value = strong_rays::channelOffset(image_, motion_, x, y, i, offset);
      if (incoming) return strong_rays::over(readColor(base_, i), value, state.opacity);
      for (auto& v : value) v *= state.opacity;
      return value;
    });
  }

 public:
  StrongRays(std::size_t w, std::size_t h)
      : image_(w, h),
        raster_(image_),
        motion_(w * h * 4),
        blur_(motion_.size()),
        base_(motion_.size()) {}

  void render(Pixels a, Pixels b, Output out, double p) {
    if (ae::copyEndpoint(image_, a, b, out, p)) return;
    const bool opaque = inputs_.prepare(a, b);
    const double t = 2 * p;
    if (t >= 1.5) {
      if (opaque) {
        std::copy(b.begin(), b.end(), out.begin());
        return;
      }
      ae::parallelPass(image_, out, [&](float, float, std::size_t i) {
        auto value = readColor(b, i);
        for (auto& channel : value) channel *= b[i + 3] / 255.f;
        return value;
      });
      return;
    }
    layer(a, base_, Phase::outgoing(t), false);
    layer(b, out, Phase::incoming(t), true);
  }
};

}  // namespace qcut::transitions
