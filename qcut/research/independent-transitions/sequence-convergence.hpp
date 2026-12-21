#pragma once

#include "ae-archive.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "sequence-color-cube.hpp"
#include "sequence-light-blur.hpp"
#include <array>

namespace qcut::transitions {

class Convergence {
  using Texture = ae::MediaArchive::Texture;
  const double step_;
  Texture grade_, matte_, vignette_;
  std::array<Texture, 4> flow_;
  std::vector<std::uint8_t> field_, next_, previous_, input_, noise_, base_, blur_, mask_, key_, lower_,
      upper_;

  struct Band {
    float x, y, scale, warp, alpha, bloom;
  };

  static float ease(float t, float a, float b) {
    const float f = std::clamp((t - a) / (b - a), 0.f, 1.f);
    return f * f * (3 - 2 * f);
  }
  // Sparse fits to the measured motion of the four luminance bands.
  // Chebyshev fits flatten out the approach to each stationary endpoint.
  static std::array<Band, 4> motion(bool incoming, float t) {
    const float x = 2 * std::clamp(t / (incoming ? 60.f : 42.f), 0.f, 1.f) - 1;
    auto drift = [x](std::array<float, 9> weights) {
      float a = 0, b = 0;
      for (int i = 8; i >= 1; --i) {
        const float c = 2 * x * a - b + weights[i];
        b = a;
        a = c;
      }
      return x * a - b + weights[0];
    };
    if (incoming) {
      const float fade = ease(t, 60, 57);
      const float high = fade * (1 - std::pow(std::max(0.f, 1 - t / 7.5f), 2.f));
      return {{
          {drift({-0.465937, 0.674936, -0.21812, -0.011624, 0.015008, 0.004571, 0.000306, -0.001764,
                  -0.002296}),
           drift({-0.236096, 0.350677, -0.155011, 0.064211, -0.024681, 0.001127, -0.000114, 0.002022,
                  0.00133}),
           drift({0.826664, 0.235457, -0.066976, 0.009162, -0.00663, 0.002459, -0.001396, 0.000633,
                  -0.000279}),
           drift({0.286741, -0.277522, -0.053227, 0.0232, 0.014007, 0.005972}), ease(t, 0, 23.5f) * fade,
           0},
          {drift({-0.515919, 0.771082, -0.311181, 0.062218, -0.007047, 0.000488, -8.4e-05, 0.000135,
                  -2.9e-05}),
           drift({-0.515202, 0.770593, -0.311818, 0.062705, -0.007126, 0.000494, -8.4e-05, 0.000135,
                  -3e-05}),
           drift({0.832423, 0.233439, -0.073719, 0.011606, -0.00619, 0.002636, -0.001323, 0.000562,
                  -0.000289}),
           drift({0.191086, -0.223125, 0.010354, 0.02162, -0.000254, 0.001593}),
           fade * (1 - std::pow(std::max(0.f, 1 - t / 14), 1.65f)),
           drift({0.188322, -0.228785, 0.014999, 0.031224, -0.000737, -0.000672})},
          {drift({-0.666096, 0.982358, -0.4158, 0.125231, -0.027417, 0.003184, -0.003774, -0.000505,
                  -5.7e-05}),
           drift({-0.978315, 1.453504, -0.545157, 0.04331, 0.025535, 0.001675, -0.003558, -0.003214,
                  -0.000287}),
           drift({0.824294, 0.234515, -0.064498, 0.010363, -0.006626, 0.002521, -0.001412, 0.000522,
                  -0.000315}),
           drift({0.159153, -0.164697, -0.011532, 0.012779, 0.001117, 0.001121}), high,
           drift({0.713015, -0.684996, -0.158292, 0.095807, 0.0747, 0.010531})},
          {drift({-0.712201, 0.564998, -0.24239, 0.077141, -0.031661, 0.01398, -0.006942, 0.002905,
                  -0.001527}),
           drift({0.326548, 0.258777, -0.111197, 0.035482, -0.014574, 0.006437, -0.003197, 0.001338,
                  -0.000703}),
           1.15f, drift({0.214998, -0.115, 1e-06, 4.7e-05, -5e-06, 1.3e-05}), high,
           drift({0.749265, -0.632003, -0.202707, 0.004061, 0.025084, 0.021884})},
      }};
    }
    const float fade = ease(t, 0, 2), high = fade * ease(t, 41, 36);
    return {{
        {drift({0.439223, 0.592018, 0.144938, -0.014181, -0.013346, -0.001017, 0.002101, 0.002326,
                -0.001567}),
         drift({0.297273, 0.371888, 0.065217, 0.011048, -0.00559, -0.010278, 0.000871, 0.008785,
                -0.005606}),
         drift({0.908341, -0.149291, -0.056522, 0.002944, -0.002956, 0.001778, -0.001019, 0.000432,
                -2.1e-05}),
         drift({0.246809, 0.245571, -0.026584, -0.012265, 0.006629, -0.002763}), fade * ease(t, 40, 26),
         0},
        {drift({0.276715, 0.376541, 0.100182, 0.000289, 0.000756, -0.000327, -0.000329, 5.9e-05,
                -0.000139}),
         drift({0.246407, 0.345076, 0.105194, 0.006014, 0.00051, 0.00026, -8.4e-05, -3e-06, -7e-05}),
         drift({0.938885, -0.1234, -0.058601, 0.006736, -0.007448, 0.004788, -0.003015, 0.001405,
                -0.00059}),
         drift({0.142355, 0.171803, 0.016866, -0.011395, 0.002088, -0.000557}),
         fade * ease(t, 40.5f, 32),
         drift({0.152372, 0.187504, 0.019173, -0.020286, 0.004215, 0.000548})},
        {drift({0.363011, 0.442718, 0.087408, 0.026428, 0.00528, -0.007103, 0.000751, 0.003819,
                -0.000717}),
         drift({0.462851, 0.655218, 0.221579, 0.033259, -0.012264, -0.00823, 0.002912, 0.006143,
                -0.001111}),
         drift({0.955624, -0.127626, -0.065946, 0.013827, -0.013744, 0.009133, -0.007292, 0.003601,
                -0.002467}),
         drift({0.137289, 0.139377, -0.008512, -0.004946, 0.001643, -0.000754}), high,
         drift({0.578499, 0.663335, -0.001992, -0.089756, 0.023047, 0.008186})},
        {drift({0.263183, 0.769835, 0.151003, -0.027537, -0.006135, -0.000352, -6e-06, 8e-05, -9.5e-05}),
         drift(
             {0.615163, 0.14525, 0.027854, -0.000859, 0.000976, -0.000153, 3.2e-05, -4.9e-05, -3.2e-05}),
         1.15f, drift({0.180491, 0.080479, 5e-06, -5.7e-05, -1.5e-05, -2e-05}), high,
         drift({0.677678, 0.635398, -0.140935, -0.020643, 0.02371, -0.018974})},
    }};
  }
  static float fraction(float x) { return x - std::floor(x); }
  static float noiseAt(float x, float y, float seed, float cells) {
    const float sx = x * cells, sy = y * cells;
    const float ix = std::floor(sx), iy = std::floor(sy);
    const float dx = sx - ix, dy = sy - iy;
    const auto fade = [](float r) { return r * r * (10 + r * (6 * r - 15)); };
    const auto at = [&](float u, float v, float step) {
      float a = fraction((ix + u) * (step * .1031f));
      float b = fraction((iy + v) * (step * .1030f));
      float c = fraction((ix + u) * (step * .0973f));
      const float bias = 33.33f + seed;
      const float salt = std::fma(c, a + bias, std::fma(b, c + bias, a * (b + bias)));
      a += salt;
      b += salt;
      c += salt;
      return (dx - u) * (2 * fraction((a + b) * c) - 1) + (dy - v) * (2 * fraction((a + c) * b) - 1);
    };
    const auto octave = [&](float frequency) {
      const float step = frequency / cells;
      const float h = fade(dx);
      return std::lerp(std::lerp(at(0, 0, step), at(1, 0, step), h),
                       std::lerp(at(0, 1, step), at(1, 1, step), h), fade(dy));
    };
    return .6f * octave(500) + .4f * octave(300);
  }
  void grainField(const Sampler& image, Pixels src, float seed, float grain) {
    ae::parallelPass(image, noise_, [&](float x, float y, std::size_t i) {
      const float u = x / image.height, v = 1 - y / image.height;
      auto offset = [&](float s) {
        const float g = std::lerp(noiseAt(u, v, s, 512), noiseAt(u, v, s, 1024), 1.f / 11);
        return (255 * .88f) * g;
      };
      // The radial mask modifies the displacement field before warping.
      const auto radial =
          ae::texture(vignette_.size, vignette_.pixels, {x / image.width, y / image.height});
      const float d = std::nearbyint(radial[0]) / 255;
      auto channel = [&](int k) {
        float a = src[i + k] / 255.f;
        for (int n = 0; n < 4; ++n) a = a < .5f ? 2 * a * d : 1 - 2 * (1 - a) * (1 - d);
        return std::lerp(std::nearbyint(a * 255), offset(seed + 2 * k), grain);
      };
      return Color{channel(0), channel(1), 0, 255};
    });
  }

  static float luma(Color c) { return .3f * c[0] + (150.f / 255) * c[1] + (28.5f / 255) * c[2]; }

  static Sampler scaled(const Sampler& image, float ratio) {
    auto dim = [ratio](std::size_t dim) { return std::max<std::size_t>(1, std::size_t(dim * ratio)); };
    return Sampler(dim(image.width), dim(image.height));
  }
  static void allocate(const Sampler& image, std::vector<std::uint8_t>& p) {
    p.resize(image.width * image.height * 4);
  }
  void gaussian(const Sampler& target, std::vector<std::uint8_t>& pixels, int radius) {
    if (radius <= 0) return;
    allocate(target, blur_);
    sequenceLightBlur(target, pixels, blur_, radius, false, true);
    sequenceLightBlur(target, blur_, pixels, radius, true, true);
  }
  void thresholds(const Sampler& image, Pixels src, bool incoming, float t) {
    const auto small = scaled(image, .34f), medium = scaled(image, .67f);
    const float distance = incoming ? 60 - t : t;
    const float light =
        incoming ? 140.f + 93.f * ease(t, 12, 0) + 93.f * std::pow(std::max(0.f, (t - 48) / 12), 1.75f)
                 : 140.f + 99.f * std::pow(std::max(0.f, 1 - t / 13), 2.45f) + 95.f * ease(t, 39, 60);
    const float highlight = incoming ? 210 + 45 * (ease(t, 15, 0) + ease(t, 14, 57))
                                     : 205 + 50 * (ease(t, 6, 0) + ease(t, 16, 59));
    const float low = 85 + 70 * ease(distance, 48, 60);
    const float high = 255 - low;
    allocate(small, mask_);
    allocate(medium, lower_);
    allocate(small, upper_);
    ae::parallelPass(medium, lower_, [&](float x, float y, std::size_t) {
      const auto c = ae::texture(image, src, {x / medium.width, y / medium.height});
      return Color{luma(c) >= low ? 255.f : 0.f, 0, 0, 0};
    });
    gaussian(medium, lower_, 33);
    ae::parallelPass(image, key_, [&](float x, float y, std::size_t i) {
      const auto amount = ae::texture(medium, lower_, {x / image.width, y / image.height})[0] / 255.f;
      auto c = readColor(src, i);
      for (auto& ch : c) ch *= amount;
      return c;
    });
    ae::parallelPass(small, mask_, [&](float x, float y, std::size_t) {
      const ae::UV uv{x / small.width, y / small.height};
      const auto c = ae::texture(image, src, uv);
      const auto lower = ae::texture(image, key_, uv);
      const float l = luma(c);
      return Color{0, luma(lower) < high ? 255.f : 0.f, l >= light ? 255.f : 0.f,
                   l >= highlight ? 255.f : 0.f};
    });
    gaussian(small, mask_, 33);
    ae::parallelPass(small, upper_, [&](float x, float y, std::size_t) {
      const ae::UV uv{x / small.width, y / small.height};
      const auto c = ae::texture(image, src, uv);
      return Color{luma(c) < 90 ? 255.f : 0.f, 0, 0, 0};
    });
    gaussian(small, upper_, 16);
  }
  Sampler prepareBand(const Sampler& image, Pixels src, bool incoming, float t, int layer) {
    const auto small = scaled(image, .34f);
    const float distance = incoming ? 60 - t : t;
    const float radius = 27.5f * ease(distance, 0, 16);
    const auto plane = scaled(image, layer ? 1.f : 1 - radius * .02f);
    allocate(plane, base_);
    ae::parallelPass(plane, base_, [&](float x, float y, std::size_t) {
      const float zoom = layer ? 1.f : 1.2f;
      const float u = .5f + zoom * (x / plane.width - .5f), v = .5f + zoom * (y / plane.height - .5f);
      if (u < 0 || u > 1 || v < 0 || v > 1) return Color{};
      auto c = ae::texture(image, layer == 1 ? Pixels(key_) : src, {u, v});
      const float mask = ae::texture(small, layer ? mask_ : upper_, {u, v})[layer] / 255.f;
      for (auto& ch : c) ch *= mask;
      return c;
    });
    if (!layer) gaussian(plane, base_, int(radius));
    return plane;
  }
  static Color screen(Color a, Color b) {
    for (int k = 0; k < 4; ++k) a[k] += b[k] * (1 - a[k] / 255);
    return a;
  }
  static ae::UV cover(const Sampler& image, float u, float v) {
    const float size = std::max(image.width, image.height);
    return {.5f + (u - .5f) * image.width / size, .5f + (v - .5f) * image.height / size};
  }

  void composite(const Sampler& image, Pixels src, Output dst, bool incoming, float t) {
    const auto bands = motion(incoming, t);
    // Only the outgoing script graph runs one update behind the renderer.
    const float controls = incoming ? t : t <= 60 * step_ + .0001 ? 56.5743f : t - 60 * step_;
    const auto delayed = motion(incoming, controls);

    const float base = incoming ? ease(t, 49, 57) : ease(t, 7.5f, 2);
    const float grade = incoming ? ease(t, 60, 30) : ease(t, 0, 20);
    thresholds(image, src, incoming, controls);
    ae::parallelPass(image, dst, [&](float, float, std::size_t i) {
      auto c = readColor(src, i);
      for (auto& ch : c) ch *= base;
      return c;
    });
    for (int k = 0; k < 4; ++k) {
      Band band = bands[k];
      constexpr float initialWarp[] = {.49869569f, .39648114f, .29869527f, .29869527f};
      band.warp = (!incoming && t <= step_ * 60 + .0001) ? initialWarp[k] : delayed[k == 3 ? 2 : k].warp;
      band.bloom = delayed[k].bloom;
      if (band.alpha <= 0) continue;
      const auto dark = prepareBand(image, src, incoming, controls, k);
      ae::parallelPass(image, input_, [&](float x, float y, std::size_t i) {
        const float u = x / image.width, v = y / image.height;
        auto direction = [&](int ch) { return 1 - 2 * noise_[i + ch] / 255.f; };
        const float dx = direction(0), dy = direction(1);
        const float a = .5f + (u - .5f - dx * band.x - (k == 3 ? .0824f : 0)) / band.scale;
        const float b = .5f + (v - .5f + dy * band.y - (k == 3 ? .2324f : 0)) / band.scale;
        if (k == 0) {
          if (a < -.1f || a > 1.1f || b < -.1f || b > 1.1f) return Color{};
          return ae::texture(dark, base_, {.5f + (a - .5f) / 1.2f, .5f + (b - .5f) / 1.2f});
        }
        if (a < 0 || b < 0 || a > 1 || b > 1) return Color{};
        return ae::texture(image, base_, {a, b});
      });
      ae::parallelPass(image, field_, [&](float x, float y, std::size_t i) {
        const float u = x / image.width, v = y / image.height;
        const auto d = ae::texture(flow_[k].size, flow_[k].pixels, cover(image, u, v));
        const float amount = band.warp * 3;
        const auto c = ae::texture(
            image, input_,
            {ae::mirror(u + (d[0] / 255 - .5f) * amount), ae::mirror(v - (d[1] / 255 - .5f) * amount)});
        auto result = readColor(dst, i);
        for (int j = 0; j < 4; ++j) {
          const float gain = j == 3 ? 1 : 1 + .22f * std::max(band.bloom, 0.f);
          result[j] = result[j] * (1 - band.alpha * c[3] / 255) + gain * c[j] * band.alpha;
        }
        return result;
      });
      std::copy(field_.begin(), field_.end(), dst.begin());
    }
    ae::parallelPass(image, dst, [&](float, float, std::size_t i) {
      return sequenceColorCube(grade_.pixels, readColor(dst, i), grade, false);
    });
  }

 public:
  Convergence(ae::MediaArchive& archive, const Texture& sparks, double step = 0)
      : step_(step),
        grade_(archive.readTexture()),
        matte_(archive.readTexture()),
        vignette_(archive.readTexture()),
        flow_{archive.readTexture(), archive.readTexture(), archive.readTexture(),
              archive.readTexture()} {
    const auto valid = [](const Texture& tex, std::size_t n, std::size_t frames) {
      ae::checkMedia(tex.size.width == n && tex.size.height == n && tex.frames.size() == frames);
    };
    valid(sparks, 720, 60);
    valid(grade_, 512, 1);
    valid(matte_, 500, 1);
    valid(vignette_, 1080, 1);
    for (const auto& tex : flow_) valid(tex, 500, 60);
  }
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& sparks, Pixels a, Pixels b,
              Output out, double p) {
    const float t = 60 * p;
    const int frame = std::clamp(int(t), 0, 59);
    const auto flecks = archive.fetch(sparks, frame);
    for (auto* tex : {&grade_, &matte_, &vignette_}) archive.fetch(*tex, 0);
    // Offset videos expose the preceding sample on the plate clock.
    const int flowFrame = p <= step_ + .000001 ? 0 : std::clamp(int(t) - 1, 0, 59);
    for (auto& tex : flow_) archive.fetch(tex, flowFrame);
    for (auto* pixels : {&input_, &previous_, &next_, &field_, &noise_, &key_})
      pixels->resize(out.size());
    // Native update order lags on the outgoing clip. Derive both seeds from time
    // so a seek never inherits state from a different edit.
    const double prev = std::max(0., p - step_);
    const float u = p;
    const float noiseA =
        .49986311f +
        u * (.0072857f +
             u * (1.58688083f +
                  u * (-2.26604188f + u * (1.94009765f + u * (-1.15452025f + u * .26645339f)))));
    const float noiseB =
        .87906458f +
        u * (.03721123f +
             u * (-1.75208962f +
                  u * (3.13025036f + u * (-4.40453515f + u * (3.81783588f - u * 1.20358281f)))));
    auto seed = [](double u) { return float(std::fmod(std::round(u * 1e6) * .001, 100.)); };
    grainField(image, a, prev > 1e-6 ? seed(prev) : 42.905f, noiseA);
    composite(image, a, previous_, false, t);
    grainField(image, b, seed(p), noiseB);
    composite(image, b, next_, true, t);
    const float fill = ease(t, 11, 35);
    const float scale = 1 + std::clamp(40 - t, 0.f, 24.f) * .01f;
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float u = x / image.width, v = y / image.height;
      auto c = readColor(next_, i);
      if (fill > 0 && c[3] < 255) {
        const auto bg =
            ae::texture(image, b, {.5f + (u - .5f) / scale - .107f, .5f + (v - .5f) / scale - .107f});
        const float q =
            fill * ae::texture(matte_.size, matte_.pixels, {u, v})[0] / 255 * (1 - c[3] / 255);
        for (int j = 0; j < 3; ++j) c[j] += q * bg[j];
      }
      const auto dust = ae::texture(sparks.size, flecks, cover(image, u, v));
      c = screen(screen(readColor(previous_, i), dust), screen(c, dust));
      c[3] = 255;
      return c;
    });
  }
};
}  // namespace qcut::transitions
