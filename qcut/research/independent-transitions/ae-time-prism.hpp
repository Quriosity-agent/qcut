#pragma once

#include "ae-keyframes.hpp"
#include "ae-media-layer.hpp"
#include "ae-motion.hpp"
#include "ae-turbulence.hpp"

namespace qcut::transitions::ae {

struct TimePrism {
  static Turbulence::Pair gradient(float x, float y, float variant, float) {
    const float seed = Turbulence::phaseSeed(x, y);
    const auto frame = [&](float tick) {
      const float step = std::fma(variant, .8031f, 34.532f + tick * 4.412f);
      const auto [u, v] = Turbulence::hash(x, y, step, 15.434f);
      const float g = u + (v + .523f);
      return Turbulence::Pair{Turbulence::fraction(std::fma(g, v, seed)),
                              Turbulence::fraction(std::fma(g, u, seed))};
    };
    auto a = frame(0), b = frame(1);
    return {2 * std::lerp(a[0], b[0], seed) - 1, 2 * std::lerp(a[1], b[1], seed) - 1};
  }

  using Buffer = std::vector<std::uint8_t>;
  const Sampler atlas{512, 14}, plate{600, 600}, square{720, 720}, portrait{720, 1280};
  Buffer curves = Buffer(512 * 14 * 4);
  float progress = 0, wipe = 0;

  float curve(int row, float time) const {
    const auto p = texture(atlas, curves, {time, (row + .5f) / 14});
    return (p[0] + (p[1] + (p[2] + p[3] / 255) / 255) / 255) / 255;
  }

  struct Column {
    UV center;
    float from, to, fall, tint, distance;
    bool active;
  };

  float phase(const Sampler& target, float x) const {
    const float spread = 1500.f / 1280 * std::min(target.width, target.height) / target.width;
    return std::clamp((x / target.width - wipe + spread) / (2 * spread), 0.f, 1.f);
  }

  Shutter motion(float t, bool incoming) const {
    const float move = progress + (1 - t) * (24.f / 54) - (incoming ? .074074f : 0);
    float exposure = progress < .351851f ? .6f : .2f;
    if (incoming && progress > .453703f && progress < .472222f)
      exposure += 12 * (progress - .453703f);
    Shutter shutter(curve(0, move), curve(0, move - .15f), 1, 1, incoming ? 1 : .75, exposure);
    shutter.taps = unsigned(8 + 4 * smoothStep(0, .2f, std::abs(shutter.offsets.back() - shutter.offsets.front())));

    return shutter;
  }

  Column optics(float t, bool incoming) const {
    // The shutter advances linearly. The dispersion pass eases over the same interval.
    const float local = progress + (1 - smoothStep(0, 1, t)) * (24.f / 54);
    const int base = incoming ? 8 : 2;
    const float weight = curve(base, local);
    const float pivot = incoming ? 1 : 0;
    const UV center{std::lerp(.5f, curve(base + 1, local) * 2 - pivot, weight),
                    1 - std::lerp(.5f, curve(base + 2, local) * 2 - pivot, weight)};
    const float fall = curve(base + 3, local) - (incoming ? 0 : .5f);
    const float start = std::max(.01f, 2 * curve(base + 4, local));
    const float end = incoming ? 1.f : .98f;
    const float tint = std::min(1.f, std::pow(curve(base + 5, local), .4f));
    const float from = incoming ? 1 / std::max(.01f, std::lerp(1.f, start, weight)) :
                                  std::lerp(1.f, 1 / start, weight);
    return {center, from, std::lerp(1.f, 1 / end, weight), fall, tint,
            320 * std::abs(end - start), incoming ? local > .333333f : local < .592592f};
  }

  static Color disperse(const Sampler& image, Pixels source, const Column& c, float u, float v, bool incoming) {
    if (!c.active) return {};
    const float du = u - c.center.u, dv = v - c.center.v;
    const float taps = incoming ? 30 : 1 + std::max(3.f, .5f * c.distance * std::sqrt(std::hypot(du, dv)));
    Color sum{}, weights{};
    for (int i = 0; i <= taps; ++i) {
      const float t = i / taps, z = std::lerp(c.from, c.to, t);
      const UV uv{mirror(c.center.u + du * z), mirror(c.center.v + dv * z)};
      const auto px = texture(image, source, uv);
      const float fall = 1 + c.fall * (2 * t - 1);
      const float tint[]{4 * t - 2, 2 - std::abs(4 * t - 2), 2 - 4 * t};
      for (int k = 0; k < 3; ++k) {
        const float w = std::lerp(1.f, std::clamp(tint[k], 0.f, 1.f), c.tint);
        weights[k] += w;
        sum[k] += px[k] * w * fall;
      }
      sum[3] += px[3];
    }
    weights[3] = std::floor(taps) + 1;
    for (int k = 0; k < 4; ++k) sum[k] /= weights[k];
    return sum;
  }

  void plane(const Sampler& frame, Pixels source, Output out, Output work, bool incoming) const {
    // Both shutters read the original frame. Only the incoming shutter renders
    // into the fixed portrait target before the dispersion pass.
    const auto& image = incoming ? portrait : frame;
    const auto& target = incoming ? frame : square;
    std::vector<Shutter> shutters;
    std::vector<Column> columns;
    shutters.reserve(image.width);
    columns.reserve(target.width);
    for (std::size_t x = 0; x < image.width; ++x)
      shutters.push_back(motion(phase(image, x + .5f), incoming));
    for (std::size_t x = 0; x < target.width; ++x)
      columns.push_back(optics(phase(target, x + .5f), incoming));

    const RasterGrid grid(image);
    parallelPass(image, work, [&](float x, float y, std::size_t) {
      const auto& shutter = shutters[int(x)];
      const auto seed = grid.seed(int(x), int(y), true);
      Color sum{};
      for (unsigned k = 0; k < shutter.taps; ++k) {
        const float u = mirror(shutter.coordinate(seed, k));
        accumulate(sum, texture(frame, source, {u, y / image.height}));
      }
      for (auto& channel : sum) channel /= shutter.taps;
      return sum;
    });
    parallelPass(target, out, [&](float x, float y, std::size_t) {
      return disperse(image, work, columns[int(x)], x / target.width, y / target.height, incoming);
    });
  }

  Color overlay(Color base, Color orange, Color yellow, Color blue) const {
    const bool fade = progress > .435185f && progress < .472222f;
    const bool pulse = progress > .361111f && progress < .379629f;
    float saturation = fade || (progress > .370370f && progress < .407407f) ? .5f : .55f;
    if (pulse) saturation = .35f;
    const auto recolor = [](Color& p, float saturation) {
      const float luma = .208539f * p[0] + .702085f * p[1] + .089373f * p[2];
      p[1] = std::lerp(luma, p[1], saturation);
      p[2] = std::lerp(luma, p[2], saturation);
    };
    recolor(yellow, .9f);
    recolor(blue, saturation);
    if (fade) blue[3] *= .7f;
    blue[1] -= (pulse ? 8.5f : 3.5f) / 60 * (blue[2] - blue[0]);
    for (int k = 0; k < 4; ++k) {
      const float top = base[k] * (1 - blue[3] / 255) + blue[k];
      const float screen = top + yellow[k] * (1 - top / 255);
      base[k] = screen + orange[k] * (k == 3 ? 1 - screen / 255 : 1);
    }
    return base;
  }

  static float key(double time, double start, double stop, float from, float to, Easing ease) {
    if (time < start) return from;
    if (time >= stop) return to;
    return std::lerp(from, to, float(ease.sample((time - start) / (stop - start))));
  }

  static float intensity(double time) {
    if (time < .733333)
      return key(time, .233333, .733333, 0, .05610256f, {1, .033984675, .788636097, 1.000536397});
    if (time < .933333)
      return key(time, .733333, .933333, .05610256f, .02204626f,
                 {.051438586, .948134104, .951090542, .958050455});
    return key(time, .933333, 1.466667, .02204626f, .00005743f,
               {.24, .549601447, .28562831, .998149375});
  }

  static float pitch(double time) {
    if (time < 1.1)
      return key(time, .233333, 1.1, 2, 2.723482f, {.372356275, .066865223, .062456612, .927416821});
    return key(time, 1.1, 1.566667, 2.723482f, 2.726253f,
               {.295625342, 3.217488025, .627258942, 3.336360714});
  }

  void ripple(const Sampler& image, Pixels source, Output out, Output scratch, double time) const {
    const Turbulence effect{intensity(time), 0, pitch(time), .25f, true};
    const Sampler noise(std::max<std::size_t>(1, image.width / 4),
                        std::max<std::size_t>(1, image.height / 4));
    Turbulence::Octave octave(noise, effect.pitch, 0, 0, 1, gradient);
    for (auto* axis : {&octave.x, &octave.y}) {
      for (auto& c : axis->cells) {
        const float t = c.fraction;
        c.blend = t * t * t * (t * (6 * t - 15) + 10);
      }
    }
    parallelPass(noise, scratch, [&](float x, float y, std::size_t) {
      Color packed;
      const auto n = octave.sample(int(x), int(noise.height - y));
      for (int i = 0; i < 2; ++i) {
        const float value = 255 / (1 + std::exp(-3 * n[i]));
        packed[2 * i] = std::floor(value);
        packed[2 * i + 1] = 255 * Turbulence::fraction(value);
      }
      return packed;
    });
    effect.warp(image, source, out, noise, scratch, effect.amount * 3 * image.width, square);
  }

  void separate(const Sampler& image, Output plane, Output viewport, double time) const {
    // The square dispersion pass resolves to RGBA8 at output size before
    // shifting red and blue. Filtering the square directly adds false edges.
    parallelPass(image, viewport, [&](float x, float y, std::size_t) {
      return samplePlate(square, plane, {x / image.width, y / image.height});
    });
    const float dx = key(time, .2, .866667, 0, .064f, {1. / 6, 1. / 6, 5. / 6, 5. / 6});
    parallelPass(image, plane, [&](float x, float y, std::size_t i) {
      const float u = x / image.width, v = y / image.height;
      const float shift = dx * u * (1 - u);
      auto c = readColor(viewport, i);
      c[0] = texture(image, viewport, {u + shift, v})[0];
      c[2] = texture(image, viewport, {u - shift, v})[2];
      return c;
    });
  }

  static float wipeAt(double time) {
    // The wipe uses a finer inverse than the displacement keyframes.
    const double f = std::clamp((time * 30 - 4) / 41, 0., 1.);
    double lo = 0, hi = 1;
    for (int i = 0; i < 14; ++i) {
      const double t = (lo + hi) * .5;
      if (cubic(0, .650957384, .633251642, 1, t) > f) hi = t;
      else lo = t;
    }
    return .95309973 * cubic(0, -.000139327, .999624076, 1, (lo + hi) * .5);
  }

  template<class Layers, class DrawField>
  static void draw(const Sampler& image, Pixels a, Pixels b, Output out, double time,
                   const Layers& layers, DrawField drawField) {
    TimePrism prism;
    // The 1.35 s clip plays three quarters of a trimmed 1.8 s composition.
    constexpr double duration = 1.8;
    time *= (duration - 1e-5) / duration;
    if (time > .828) time += .024;
    prism.progress = time / duration;
    prism.wipe = wipeAt(time);
    drawField(layers[0], time, prism.atlas, prism.curves);
    const auto& square = prism.square;
    const std::size_t bytes = square.width * square.height * 4;
    Buffer left(std::max(bytes, out.size())), right(out.size());
    Buffer work(prism.portrait.width * prism.portrait.height * 4);
    prism.plane(image, a, left, out, false);
    prism.separate(image, left, out, time);
    prism.plane(image, b, right, work, true);

    std::array<Buffer, 4> plates;
    for (int i = 0; i < 4; ++i) {
      plates[i].resize(600 * 600 * 4);
      drawField(layers[i + 1], time, prism.plate, plates[i]);
    }

    parallelPass(square, work, [&](float x, float y, std::size_t) {
      const float u = x / square.width, v = y / square.height;
      const float alpha = texture(prism.plate, plates[0], {u, 1 - v})[3] / 255;
      const float local = prism.progress + (1 - alpha) * (24.f / 54) + .037037f;
      const float scale = std::max(.01f, 2 * prism.curve(1, local));
      const UV uv{.5f + (u - .5f) / scale, .5f + (v - .5f) / scale};
      const auto base = mixColor(texture(image, left, uv), texture(image, right, uv),
                                 smoothStep(.549019f, .607843f, local));
      const UV mask{u, v};
      return prism.overlay(base, texture(prism.plate, plates[1], mask),
                           texture(prism.plate, plates[2], mask), texture(prism.plate, plates[3], mask));
    });
    prism.ripple(image, work, out, right, time);
  }
};

}  // namespace qcut::transitions::ae
