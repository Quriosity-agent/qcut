#pragma once

#include "ae-archive.hpp"
#include "ae-keyframes.hpp"
#include "lua-optics.hpp"

namespace qcut::transitions {

class GlitchBlur {
  using Texture = ae::MediaArchive::Texture;
  using Pair = ae::Point<2>;
  using Path = ae::Track<2>;
  using Ease = ae::Easing;
  Texture levels_, contrast_;
  std::vector<std::uint8_t> work_, cube_;
  const Sampler table_{289, 17};

  static ae::Segment<2> leg(int start, int stop, Pair a, Pair b, Pair c, Pair d,
                            Ease ease = {.333333, 0, .666667, 1}) {
    ae::Segment<2> result{double(start), double(stop), a, d, ease};
    result.path.emplace(a, b, c, d);
    return result;
  }

  // Positions are offsets from the centre of the 720-unit reference canvas.
  static std::array<Pair, 4> centers(double t) {
    constexpr Ease first{1, 0, .666667, 1};
    static const Path camera{leg(16, 20, {0, 0}, {.125, -.041667}, {-7, -40.458333}, {-7, -40}),
                             leg(20, 23, {-7, -40}, {-7, -39.583333}, {-4, 6}, {-4, 6}),
                             leg(23, 27, {-4, 6}, {-4, 6}, {3, -3}, {3, -3}),
                             leg(27, 31, {3, -3}, {3, -3}, {2.212457, .232049}, {2.146989, .679511},
                                 {.333333, 0, .666667, .715652}),
                             leg(31, 35, {2.146989, .679511}, {2.087575, 1.085596},
                                 {-.163556, -.071466}, {0, 0}, {.333333, .455429, .666667, 1})};
    static const Path red{
        leg(16, 20, {0, 0}, {0, .5625}, {5.856603, 44.385747}, {6, 44.036452}, first),
        leg(20, 23, {6, 44.036452}, {6.035384, 43.950263}, {11.569444, -10}, {11.444444, -10}),
        leg(23, 25, {11.444444, -10}, {11.016699, -10}, {-.326824, 17.165605},
            {-.287466, 17.142518}, {.333333, 0, .666667, .323398}),
        leg(25, 27, {-.287466, 17.142518}, {-.021203, 16.986335}, {1.341596, 3.235464},
            {1.242355, -1.473891}, {.13581, .436092, .367627, .879366}),
        leg(27, 35, {1.242355, -1.473891}, {1.211574, -2.934558}, {.136345, .0401}, {0, 0},
            {.175403, .938506, .474075, 1})};
    static const Path green{
        leg(16, 20, {0, 0}, {0, 5.666667}, {-2.407408, 37.5}, {0, 34}, first),
        leg(20, 23, {0, 34}, {2.407408, 30.5}, {14.562296, -20.786489}, {14.444444, -21}),
        leg(23, 25, {14.444444, -21}, {14.168736, -21.499499}, {.687705, 10.21167},
            {.712534, 9.142518}, {.333333, 0, .666667, .397238}),
        leg(25, 27, {.712534, 9.142518}, {.721353, 8.762808}, {5.394989, -3.353338},
            {5.159120, -5.786904}, {.074355, .28584, .313248, .924684}),
        leg(27, 35, {5.15912, -5.786904}, {5.097313, -6.424589}, {.041720, .138984}, {0, 0},
            {.181081, .158053, .486713, 1})};
    static const Path blue{
        leg(16, 20, {0, 0}, {-.333333, 3.333333}, {-7.333333, 23.5}, {-2, 20}, first),
        leg(20, 23, {-2, 20}, {3.333333, 16.5}, {32.0625, -21.125}, {32, -21}),
        leg(23, 25, {32, -21}, {31.752805, -20.505609}, {-8.094631, 3.355697},
            {-8.287466, 4.142518}, {.333333, 0, .666667, .578666}),
        leg(25, 27, {-8.287466, 4.142518}, {-8.468334, 4.880515}, {9.572621, -9.192186},
            {11.899796, -10.470711}, {.076458, .183811, .315075, .951491}),
        leg(27, 35, {11.899796, -10.470711}, {12.549706, -10.827764}, {-.065287, -.044887}, {0, 0},
            {.180893, .08048, .486308, 1})};
    return {camera.at(t).value(), red.at(t).value(), green.at(t).value(), blue.at(t).value()};
  }

  struct State {
    Pair scale;
    int radius;
    float length, angle, amount, brightness, opacity, level;
    explicit State(double t) {
      auto value = [&](double start, double end, double a, double b,
                       Ease curve = {1. / 3, 0, 2. / 3, 1}) {
        if (t >= end) return b;
        if (t < start) return a;
        return std::lerp(a, b, curve.sample((t - start) / (end - start)));
      };
      constexpr Ease linear{1. / 6, 1. / 6, 5. / 6, 5. / 6};
      scale[0] = t < 23 ? value(16, 23, 1, .85, {.912823972, 0, .896805894, 1})
                        : value(23, 31, .85, 1, {.065326223, 0, .002249997, 1});
      scale[1] = t < 23 ? value(16, 23, 1, .95, {.916805321, 0, .966805291, 1})
                        : value(23, 31, .95, 1, {.010722177, 0, 2. / 3, 1});
      radius =
          int(t < 20   ? value(16, 20, 0, 8, {1. / 3, 0, 2. / 3, .300291545})
              : t < 23 ? value(20, 23, 8, 20, {1. / 3, .349854228, 2. / 3, 1})
              : t < 25 ? value(23, 25, 20, 8)
              : t < 27 ? value(25, 27, 8, 18, {1. / 3, 0, 2. / 3, .999326574})
                       : value(27, 35, 18, 0, {.155708304, .000497306, .075553988, .997047478}));
      amount = t < 23 ? value(16, 23, 0, .006, {.762143, 0, .57642848, 1})
                      : value(23, 29, .006, 0, {1. / 3, 0, .342004743, 1});
      angle = ae::radians * (t < 20 ? 90 : t < 23 ? 119 : t < 25 ? 57 : t < 28 ? 100 : 65);
      length = t < 20   ? value(16, 20, 0, 20)
               : t < 23 ? value(20, 23, 20, 47.4)
               : t < 25 ? value(23, 25, 47.4, 5, {1. / 3, 0, 2. / 3, .91684137})
               : t < 28 ? value(25, 28, 5, 0, {1. / 3, 1.05777778, 2. / 3, 2.17430556})
               : t < 31 ? Ease{1. / 3, 5.87152784, 2. / 3, 0}.sample((t - 28) / 3, 0)
                        : 0;
      level = 1 - (t < 18   ? value(16, 18, .6, .3, {.7749991, 0, .9999, 1})
                   : t < 21 ? value(18, 21, .3, .24074074, {1. / 3, 0, 2. / 3, -6.5})
                            : value(21, 25, .24074074, 0, {1. / 3, 2.46153847, 2. / 3, 1}));
      brightness = t < 18   ? value(17, 18, -.22, .04, linear)
                   : t < 23 ? value(18, 23, .04, .36, linear)
                            : value(23, 26, .36, .04, linear);
      opacity = value(17, 26, 1, 0, linear);
    }
  };

  void motion(const Sampler& image, Pixels source, const State& s, double t) {
    const auto position = centers(t);
    const float w = image.width, h = image.height, unit = std::min(w, h) / 720;
    ae::parallelPass(image, work_, [&](float x, float y, std::size_t) {
      const float px = (x - w * .5f - position[0][0] * unit) / s.scale[0] + w * .5f;
      const float py = (y - h * .5f - position[0][1] * unit) / s.scale[1] + h * .5f;
      Color result{};
      for (int c = 0; c < 3; ++c) {
        const auto offset = position[c + 1];
        const auto sample = image.sample(source, ae::mirror((px - unit * offset[0]) / w),
                                         ae::mirror((py - unit * offset[1]) / h));
        result[c] = sample[c];
        result[3] = std::max(result[3], sample[3]);
      }
      return result;
    });
  }

  void distort(const Sampler& image, const State& state, Output out) {
    if (state.amount == 0) {
      std::copy(work_.begin(), work_.end(), out.begin());
      return;
    }
    const auto grid = LuaOptics::channel(image, 0, 2, {3.11f, 10.71f});
    const float gain = 1.5f * image.width * state.amount;
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      const auto delta = grid.sample(int(x), int(image.height - y));
      const float u = (x + gain * std::tanh(delta[0] * 1.5f)) / image.width;
      const float v = (y - gain * std::tanh(delta[1] * 1.5f)) / image.height;
      return image.sample(work_, ae::mirror(u), ae::mirror(v));
    });
  }

  void streak(const Sampler& image, const State& state, Pixels src) {
    const int count = std::clamp(int(std::ceil(state.length / 2.5f)), 0, 32);
    const float spacing =
        state.length / (count + .0001f) * std::min(image.width, image.height) / 720;
    const float dx = spacing * std::cos(state.angle), dy = -spacing * std::sin(state.angle);
    ae::parallelPass(image, work_, [&](float x, float y, std::size_t index) {
      auto color = readColor(src, index);
      // The symmetric sweep starts at zero and counts the centre three times.
      const float center = count ? 3 : 1;
      for (auto& v : color) v *= center;
      for (int i = 1; i < count; ++i) {
        const auto a = image.sampleXY(src, x + i * dx, y + i * dy);
        const auto b = image.sampleXY(src, x - i * dx, y - i * dy);
        for (int c = 0; c < 4; ++c) color[c] += a[c] + b[c];
      }
      for (auto& v : color) v = std::nearbyint(v / (2 * count + 1));
      // The exported exposure pass is neutral. The black layer attenuates RGB
      // before the grade, including on frames with no directional taps.
      for (int c = 0; c < 3; ++c) color[c] = std::min(color[3], color[c]) * state.level;
      color[3] = 255 - (255 - color[3]) * state.level;
      return color;
    });
  }

  void grade(const Texture& atlas, float brightness) {
    cube_.resize(289 * 17 * 4);
    // Grade-atlas rows are packed as B slices of RG. The derived cube uses
    // G slices of BR, preserving one RGBA8 quantization before the curves.
    ae::parallelPass(table_, cube_, [&](float x, float y, std::size_t) {
      Color color{(y - .5f) * (255.f / 16), int(x / 17) * (255.f / 16),
                  (int(x) % 17) * (255.f / 16), 255};
      auto adjust = [&](int row, float factor) {
        const float z = 16 * color[2] / 255;
        const float u = .5f + 16 * color[0] / 255;
        const float v = .5f + 16 * color[1] / 255 + 17 * (2 * row + (factor > 0));
        const auto a = atlas.size.sampleXY(atlas.pixels, 17 * std::floor(z) + u, v);
        const auto b = atlas.size.sampleXY(atlas.pixels, 17 * std::ceil(z) + u, v);
        color = mixColor(color, mixColor(a, b, z - std::floor(z)), std::abs(factor));
      };
      if (std::abs(brightness) > .01f) adjust(0, brightness);
      adjust(1, .61f);
      adjust(9, -.03f);
      adjust(6, .21f);
      adjust(5, .11f);
      adjust(2, .1f);
      return color;
    });
    ae::parallelPass(table_, cube_, [&](float, float, std::size_t index) {
      auto color = readColor(cube_, index);
      const float peak = std::max({color[0], color[1], color[2]});
      const float newPeak = levels_.size.sample(levels_.pixels, peak / 255, .25f)[0];
      const float gain =
          peak == 0 ? 0 : std::lerp(1.f, newPeak / peak, std::max(0.f, 1 - peak / 204));
      for (int c = 0; c < 3; ++c)
        color[c] = contrast_.size.sample(contrast_.pixels, color[c] * gain / 255, .25f)[0];
      return color;
    });
  }

 public:
  explicit GlitchBlur(ae::MediaArchive& archive)
      : levels_(archive.readTexture()), contrast_(archive.readTexture()) {
    for (const auto* tex : {&levels_, &contrast_})
      ae::checkMedia(tex->frames.size() == 1 && tex->size.width == 256 && tex->size.height == 100);
  }
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& atlas, Pixels a, Pixels b,
              Output out, double p) {
    ae::checkMedia(atlas.size.width == 289 && atlas.size.height == 374 && atlas.frames.size() == 1);
    const double t = 16 + 19 * p;
    const State state(t);
    work_.resize(out.size());
    motion(image, t < 23 ? a : b, state, t);
    if (state.radius > 0) {
      LuaOptics::defocus(image, work_, out, state.radius, false, true);
      LuaOptics::defocus(image, out, work_, state.radius, true, true);
    }
    distort(image, state, out);
    streak(image, state, out);
    if (state.opacity == 0) {
      std::copy(work_.begin(), work_.end(), out.begin());
      return;
    }
    archive.fetch(atlas, 0);
    archive.fetch(levels_, 0);
    archive.fetch(contrast_, 0);
    grade(atlas, state.brightness);
    ae::parallelPass(image, out, [&](float, float, std::size_t i) {
      auto base = readColor(work_, i);
      const float scale = 16 / std::max(1.f, base[3]);
      const float u = base[2] * scale + .5f, v = base[0] * scale + .5f, slice = base[1] * scale;
      const auto a = table_.sampleXY(cube_, u + 17 * std::floor(slice), v);
      const auto b = table_.sampleXY(cube_, u + 17 * std::ceil(slice), v);
      auto adjustment = mixColor(a, b, slice - std::floor(slice));
      for (int c = 0; c < 3; ++c) adjustment[c] = std::min(base[3], std::nearbyint(adjustment[c]));
      adjustment[3] = base[3];
      const float remain = 1 - state.opacity * base[3] / 255;
      for (int c = 0; c < 4; ++c) base[c] = remain * base[c] + state.opacity * adjustment[c];
      return base;
    });
  }
};
}  // namespace qcut::transitions
