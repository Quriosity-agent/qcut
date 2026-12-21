#pragma once
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "lua-optics.hpp"
#include "sequence-films.hpp"
namespace qcut::transitions {
#ifdef QCUT_METAL_AE_APERTURE
bool metalSpiral(const Sampler& image, Output pixels, const Sampler& target, float step,
                 const std::array<ae::UV, 120>& taps, const int (&kernel)[9]);
#endif

class GoldSpots {
  using Texture = ae::MediaArchive::Texture;
  using Buffer = std::vector<std::uint8_t>;
  Buffer mixed, softened, reduced;
  static constexpr int kernel[] = {20, 19, 17, 15, 13, 11, 8, 5, 2};
  Texture warm;

  using Spiral = std::array<ae::UV, 120>;

  void aperture(const Sampler& image, const Sampler& target, float amount) {
    const float w = image.width, h = image.height;

    Spiral taps;
    float x = 0, y = .7f * amount * std::max(w, h) / 720, r = 1;
    for (auto& t : taps) {
      auto dx = -.73735f * x - .67539f * y;
      y = .67539f * x - .73735f * y;
      x = dx;
      t = {x * (r - 1), -y * (r - 1)};
      r += 1 / r;
    }
    const float step = std::min(image.width, image.height) * amount * .375f / 720;
#ifdef QCUT_METAL_AE_APERTURE
    if (metalSpiral(image, mixed, target, step, taps, kernel)) return;
#endif
    reduced.resize(target.width * target.height * 4);
    softened.resize(mixed.size());
    ae::parallelPass(target, reduced, [&](float x, float y, std::size_t) {
      x *= w / target.width;
      y *= h / target.height;
      Color accum{}, weight{};
      for (auto t : taps) {
        const auto c = image.sampleXY(mixed, x + t.u, y + t.v);
        for (int i = 0; i < 3; ++i) {
          const float v = c[i] / 255, d = v * v * v, s = .4f + 539.35f * d * d * d;
          accum[i] += s * c[i];
          weight[i] += s;
        }
      }
      for (int i = 0; i < 3; ++i) accum[i] /= weight[i];
      accum[3] = image.sampleXY(mixed, x, y)[3];
      return accum;
    });
    smooth(target, reduced, image, softened, step, true);
    smooth(image, softened, image, mixed, step, false);
  }
  static void smooth(const Sampler& src, Pixels data, const Sampler& target, Output out, float step,
                     bool horizontal) {
    const float dx = horizontal ? step : 0, dy = horizontal ? 0 : step;

    ae::parallelPass(target, out, [&](float x, float y, std::size_t) {
      auto sample = [&](float t) {
        return src.sample(data, (x + t * dx) / target.width, (y + t * dy) / target.height);
      };
      auto sum = sample(0);
      for (float& c : sum) c *= 20;
      float total = 20;
      for (int j = 1; j <= 8; ++j) {
        const auto a = sample(-j), b = sample(j);
        for (int i = 0; i < 4; ++i) sum[i] += kernel[j] * (a[i] + b[i]);
        total += 2 * kernel[j];
      }
      for (float& c : sum) c /= total;
      return sum;
    });
  }
  Buffer light, field, mask;
  std::array<Buffer, 6> chain;
  static float noise(float x, float y, float time) {
    const float u = std::floor(x), v = std::floor(y);
    x -= u;
    y -= v;
    auto dot = [&](int i, int j) {
      const auto g = LuaOptics::gradient(u + i, v + j, .3973f / .8031f, time);
      return g[0] * (x - i) + g[1] * (y - j);
    };
    auto q = [](float k) { return k * k * k * (10 + k * (6 * k - 15)); };
    return std::lerp(std::lerp(dot(0, 0), dot(1, 0), q(x)), std::lerp(dot(0, 1), dot(1, 1), q(x)), q(y));
  }
  void scatter(const Sampler& im) {
    field.resize(im.width * im.height * 4);
    const float pitch = 7.2f / std::min(im.width, im.height);
    // The authoring clock is frozen independently of the transition timestamp.
    constexpr float clock = 8.546627f;

    ae::parallelPass(im, field, [&](float x, float y, std::size_t) {
      const float u = x / im.width, v = 1 - y / im.height;
      float dx = (u / 1.38f - 10) * pitch * im.width, dy = (v / .45f - 10) * pitch * im.height;
      const auto base = noise(dx, dy, 2 * clock);
      const auto fine = noise(dx / .56f, dy / .56f, 2 * clock);
      const float t = .5f + 156 * ((base + .6f * fine) / 3.2f - .06f);
      const float f = smoothStep(.2f, 1.f, t);
      float vv = ae::mirror(v + clock / 6);
      auto c = warm.size.sample(warm.pixels, ae::mirror(u + clock / 6), 1 - vv);
      c[3] = 255 * f;
      return c;
    });
  }
  static float gray(Color c) {
    return smoothStep(.5f, 1, (.299f * c[0] + .587f * c[1] + .114f * c[2]) / 255);
  }
  static float isolate(Color c, float threshold) {
    return std::clamp(5 * (.333f * (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]) / 65025 - threshold), 0.f,
                      1.f);
  }
  void shine(const Sampler& im, const Sampler& half, Pixels a, Pixels b, float p) {
    if (field.size() != half.width * half.height * 4) scatter(half);
    light.resize(field.size());
    mask.resize(mixed.size());
    const float aMix = 1 - smoothStep(.5f, 1, p), bMix = smoothStep(0, .5f, p);
    ae::parallelPass(im, mask, [&](float, float, std::size_t i) {
      auto c = readColor(mixed, i);
      for (int k = 0; k < 4; ++k) c[k] = std::max({c[k], aMix * a[i + k], bMix * b[i + k]});
      return c;
    });
    const float step = std::min(im.width, im.height) / 90.f;
    ae::parallelPass(half, light, [&](float x, float y, std::size_t idx) {
      auto warmPixel = readColor(field, idx);
      if (warmPixel[3] == 0) return Color{};
      float u = x / half.width, v = y / half.height;
      auto c = im.sample(mask, u, v);
      float strength = isolate(c, .73f);
      if (strength <= 0) return Color{};
      for (int i : {-1, 1})
        for (int j : {-1, 1})
          strength *= 1 - isolate(im.sample(mask, u + i * .021f, v + j * .0087f), .8f);
      if (strength <= 0) return Color{};
      float total = 1, mean = gray(c);
      for (int k = 1; k <= 8; ++k) {
        float f = std::exp(-.03125f * k * k);
        for (int i : {-1, 1}) {
          mean += f * (gray(im.sample(mask, u + k * i * step / im.width, v)) +
                       gray(im.sample(mask, u, v + k * i * step / im.height)));
        }
        total += 4 * f;
      }
      strength *= smoothStep(.1f, .2f, gray(c) - mean / total) * warmPixel[3] / 255;
      for (int k = 0; k < 3; ++k)
        c[k] = strength * (4.65f * warmPixel[k] - (k == 2 ? 1.08f : 1.26f) * 255 - .25f * c[k]);
      return c;
    });
  }
  static float linear(float sample) {
    static const auto table = [] {
      std::array<float, 4097> t{};
      for (int i = 0; i <= 4096; ++i) t[i] = std::pow(i / 4096.f, 2.4f);
      return t;
    }();
    return table[std::clamp(int(sample * (4096.f / 255) + .5f), 0, 4096)];
  }
  struct ActiveRows {
    struct Span {
      int left, right;
    };
    std::vector<Span> rows;
    void build(const Sampler& src, Pixels pixels, const Sampler& dst,
               float padX, float padY, bool append = false) {
      if (!append) rows.assign(dst.height, {int(dst.width), -1});
      const float dx = float(dst.width) / src.width, dy = float(dst.height) / src.height;
      for (std::size_t y = 0; y < src.height; ++y) {
        int left = int(src.width), right = -1;
        for (std::size_t x = 0; x < src.width; ++x) {
          const auto k = 4 * (y * src.width + x);
          if (!(pixels[k] | pixels[k + 1] | pixels[k + 2])) continue;
          left = std::min(left, int(x));
          right = int(x);
        }
        if (right < 0) continue;
        // The bilinear footprint can reach half a source pixel past its texel.
        const int x0 = std::floor((left - .5f) * dx - padX);
        const int x1 = std::ceil((right + 1.5f) * dx + padX);
        const int y0 = std::max(0, int(std::floor((y - .5f) * dy - padY)));
        const int y1 = std::min(int(dst.height) - 1, int(std::ceil((y + 1.5f) * dy + padY)));
        for (int j = y0; j <= y1; ++j) {
          rows[j].left = std::min(rows[j].left, x0);
          rows[j].right = std::max(rows[j].right, x1);
        }
      }
    }
    bool contains(float x, float y) const {
      const auto& r = rows[std::size_t(y)];
      return x >= r.left && x <= r.right;
    }
  } active;
  void rays(const Sampler& half, const Sampler& small, bool longRay) {
    static constexpr float sizes[] = {1, 1, 1.5f, 1.5f, 2, 2};
    static constexpr int lengths[] = {8, 8, 8, 16, 32, 64};

    for (int j = 0; j < 6; ++j) {
      const auto& from = j ? small : half;
      const auto& pixels = j ? chain[j - 1] : light;
      auto& result = chain[j];
      result.resize(small.width * small.height * 4);
      const float s = sizes[j] * std::min(small.width, small.height) / 360;
      const float dx = s * (j % 2 ? -std::sin(.9f) : std::cos(.9f)) * 1.78f * .91f;
      const float dy = -s * (j % 2 ? std::cos(.9f) : std::sin(.9f)) * 1.78f * .91f;

      // Short rays offset all three channels. The gamma pass samples one row.
      const float padX = longRay ? s * .424264f * lengths[j]
                                 : 13.6f * std::abs(dx) + small.width * .00346482f;
      const float padY = longRay ? 0 : 13.6f * std::abs(dy) + small.height * .00346482f;
      active.build(from, pixels, small, padX + 1, padY + 1);
      ae::parallelPass(small, result, [&](float x, float y, std::size_t) {
        if (!active.contains(x, y)) return Color{};
        auto sample = [&](float x, float y) {
          return from.sample(pixels, x / small.width, y / small.height);
        };
        Color c = sample(x, y);
        if (longRay) {
          for (int i = 0; i < 3; ++i) c[i] = linear(c[i]);
          float norm = 1;
          for (int k = 1; k < lengths[j]; ++k) {
            float z = 4.f * k / lengths[j], w = std::exp(-.5f * z * z);
            norm += 2 * w;
            for (int a : {-1, 1}) {
              auto q = sample(x + s * .424264f * a * k, y);
              for (int i = 0; i < 3; ++i) c[i] += w * linear(q[i]);
            }
          }
          for (int i = 0; i < 3; ++i) c[i] = 255 * std::pow(c[i] / norm, 1 / 2.4f);
        } else {
          for (float& z : c) z *= 20;
          float norm = 20;
          for (int k = 1; k <= 8; ++k) {
            norm += 2 * kernel[k];
            for (int i = 0; i < 3; ++i)
              for (int a : {-1, 1}) {
                const float t = (1.7f - .7f * i) * a * k;
                c[i] += kernel[k] * sample(x + small.width * .00346482f + t * dx,
                                           y - small.height * .00346482f + t * dy)[i];
              }
          }
          for (float& z : c) z /= norm;
        }
        return c;
      });
    }
  }
  void composite(const Sampler& im, const Sampler& half, const Sampler& small, Output out, float grade,
                 bool longRay) {
    if (!longRay) active.build(half, light, im, 1, 1);
    for (int j = longRay ? 0 : 1; j < 6; j += longRay ? 1 : 2)
      active.build(small, chain[j], im, 1 + im.width * .0001f, 1 + im.height * .0001f, !longRay || j > 0);
    ae::parallelPass(im, out, [&](float x, float y, std::size_t i) {
      auto c = readColor(out, i);
      if (!active.contains(x, y)) return c;
      float u = x / im.width, v = y / im.height;
      if (!longRay) {
        auto dot = half.sample(light, u, v);
        for (int i = 0; i < 3; ++i) c[i] += dot[i] * grade;
      }
      for (int j = longRay ? 0 : 1; j < 6; j += longRay ? 1 : 2) {
        float d = j == 5 && !longRay ? .0001f : 0.f;
        auto value = small.sample(chain[j], u + d, v - d);
        const float power = grade * 1.1f * (longRay ? (j < 4 ? 1 : 1.5f) : 2.2f);
        for (int k = 0; k < 3; ++k) c[k] += (255 - c[k]) * std::min(1.f, value[k] * power / 255);
      }
      for (int k = 0; k < 3; ++k) c[k] = std::min(c[3], c[k]);
      return c;
    });
  }

 public:
  GoldSpots(ae::MediaArchive& archive, Texture& lut) : warm(archive.readTexture()) {
    ae::checkMedia(lut.size.width == 512 && lut.size.height == 512 && warm.frames.size() == 1);
  }
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& tex, Pixels a, Pixels b,
              Output out, double p) {
    if (field.empty()) archive.fetch(warm, 0);
    const auto lut = archive.fetch(tex, 0);
    const float frac = 1 - std::abs(2 * p - 1);
    const float amount = .6f * frac, scale = 1 - .3f * amount;
    const auto resize = [&](std::size_t n) { return std::max<std::size_t>(1, n * scale); };
    const Sampler target{resize(image.width), resize(image.height)};
    mixed.resize(out.size());
    const float blend = smoothStep(.3f, .7f, p);
    ae::parallelPass(image, mixed, [&](float, float, std::size_t k) {
      return mixColor(readColor(a, k), readColor(b, k), blend);
    });
    aperture(image, target, amount);
    const float grade = std::min(1.f, frac * 2);
    ae::parallelPass(image, out, [&](float, float, std::size_t k) {
      auto c = readColor(mixed, k);
      auto col = SequenceFilms::tint(tex.size, lut, c, grade);
      col[3] = c[3];
      for (int k = 0; k < 3; ++k) col[k] = std::min(c[3], col[k]);
      return col;
    });

    auto side = [](std::size_t d, std::size_t scale) { return std::max<std::size_t>(1, d / scale); };
    Sampler half{side(image.width, 2), side(image.height, 2)};
    Sampler small{side(image.width, 5), side(image.height, 5)};
    shine(image, half, a, b, p);
    // Diagonal RGB ghosts and the horizontal streak have distinct kernels.
    for (bool longRay : {false, true}) {
      rays(half, small, longRay);
      composite(image, half, small, out, grade, longRay);
    }
  }
};
}  // namespace qcut::transitions
