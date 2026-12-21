#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-keyframes.hpp"
#include "ae-layers.hpp"
#include <numbers>

namespace qcut::transitions {
class SequenceProjector {
  using Texture = ae::MediaArchive::Texture;
  using Frame = std::vector<std::uint8_t>;
  Frame source_, work_;
  static constexpr float rad = std::numbers::pi_v<float> / 180;

  static double ease(double x, ae::Easing curve) {
    if (x < 0 || x >= 1) return std::clamp(x, 0., 1.);
    double lo = 0, hi = 1;
    for (int i = 0; i < 14; ++i) {
      double t = (lo + hi) / 2;
      if (ae::cubic(0, curve.x1, curve.x2, 1, t) > x)
        hi = t;
      else
        lo = t;
    }
    return ae::cubic(0, curve.y1, curve.y2, 1, (lo + hi) / 2);
  }

  static float exposure(double t) {
    constexpr double level[] = {-.029329, .061458, .234502, .429275, .573064, .742723,
                                .793269,  .657736, .258233, .393302, .904124, .883879,
                                .617562,  .842879, .874786, .094324};
    constexpr double y[][2] = {{1. / 6, .757829},   {.127054, .822869},    {.15737, .855147},
                               {.196215, .81834},   {.15396, .891839},     {.363043, 1.140114},
                               {.052255, .671029},  {.111604, .944841},    {-.163147, .601506},
                               {.105368, .919969},  {-2.019326, -.179555}, {.089668, .987171},
                               {-.015164, .904866}, {.671807, 2.955046},   {.079926, 5. / 6}};
    const int i = std::clamp(int(t) - 2, 0, 14);
    double f = ease(t - i - 2, {1. / 6, y[i][0], 5. / 6, y[i][1]});
    return std::pow(.75, -std::lerp(level[i], level[i + 1], f));
  }

  struct Weight {
    float offset, weight;
  };
  static std::vector<Weight> weights(float radius, float sigma) {
    std::vector<Weight> kernel;
    float total = 0;
    for (int i = -int(radius); i <= int(radius); ++i) {
      const float q = i * 15 / (radius * sigma);
      const float w = std::exp(-.5f * q * q) * 1.02f - .01f;
      kernel.push_back({i / 720.f, w});
      total += w;
    }
    for (auto& tap : kernel) tap.weight /= total;
    return kernel;
  }

  static Color gamma(Color c) {
    for (float& v : c) v = 255 * std::pow(std::clamp(v, 0.f, 1.f), 1 / 2.2f);
    return c;
  }

  static void accumulate(Color& sum, Color value, float weight) {
    static const auto linear = []() {
      std::array<float, 255 * 256 + 1> value{};
      for (std::size_t i = 0; i < value.size(); ++i) value[i] = std::pow(i / (255.f * 256), 2.2f);
      return value;
    }();
    for (int i = 0; i < 4; ++i) {
      auto key = std::clamp(int(std::nearbyint(value[i] * 256)), 0, 255 * 256);
      sum[i] += linear[key] * weight;
    }
  }

  static void blur(const Sampler& size, Pixels src, Output dst, float radius, float sigma) {
    if (radius < 1) {
      std::copy(src.begin(), src.end(), dst.begin());
      return;
    }
    struct Tap {
      int base;
      float mix, weight;
    };
    const int n = size.width;
    constexpr int stride = 4;
    std::vector<Tap> kernel;
    for (auto tap : weights(radius, sigma)) {
      const float p = std::nearbyint(tap.offset * n * 256) / 256;
      kernel.push_back({int(std::floor(p)), p - std::floor(p), tap.weight});
    }
    ae::parallelPass(size, dst, [&](float x, float, std::size_t k) {
      int ix = int(x);
      Color sum{};
      for (auto tap : kernel) {
        int pos = ix + tap.base;
        auto lo = k + (std::clamp(pos, 0, n - 1) - ix) * stride,
             hi = k + (std::clamp(pos + 1, 0, n - 1) - ix) * stride;
        auto value = mixColor(readColor(src, lo), readColor(src, hi), tap.mix);
        accumulate(sum, value, tap.weight);
      }
      return gamma(sum);
    });
  }
  static void expandBlur(const Sampler& src, Pixels pixels, const Sampler& image, Output dst,
                         float radius) {
    const auto kernel = weights(radius, 6);
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t) {
      Color sum{};
      const float u = x / image.width, v = y / image.height;
      for (const auto& tap : kernel) {
        const auto c = src.sample(pixels, u, v + tap.offset);
        accumulate(sum, c, tap.weight);
      }
      return gamma(sum);
    });
  }

 public:
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate, Pixels a, Pixels b,
              Output out, double p) {
    const double t = 25 * p;
    const bool left = p < .4;
    const float w = image.width, h = image.height;
    const auto dust = archive.fetch(plate, int(t));
    const float angle = left ? -15 * ease((t * 1.000001 - 4) / 6, {.33333333, 0, .66666667, 1})
                             : 30 * (1 - ease((t - 16) / 6, {1. / 6, 1. / 6, .22, 1}));
    const float move = left ? ease((t * 1.000001 - 4) / 6, {.333333, 0, .666667, 1})
                            : ease((t - 16) / 6, {.166667, .166667, .666667, 1}) - 1;
    const float slope = std::sin(-angle * rad);
    source_.resize(out.size());
    work_.resize(out.size());
    ae::parallelPass(image, source_, [&](float x, float y, std::size_t) {
      float u = x / w + slope * (1 - y / h) + move * 100 / 1280;
      auto c = image.sample(left ? a : b, u, y / h);
      const auto edge =
          smoothStep(0, std::min(.03f, std::abs(angle) / 800), 1 - 2 * std::abs(u - .5f));
      for (float& v : c) v *= edge;
      return c;
    });
    const int radius = std::floor(22.5 * (left ? ease(t * 1.000001 - 4, {1. / 3, 0, 5. / 6, 1})
                                               : 1 - ease((t - 19) / 3, {1. / 6, 0, 5. / 6, 1})));
    blur(image, source_, work_, radius, 4);

    const float reach =
        left ? 91 * rad * (1 - ease(t / 10, {1, 0, 2. / 3, .778461538}))
             : -1.3 * std::atan(1202 * h / (490 * w)) * ease((t - 15) / 10, {1. / 6, 1. / 6, .39, 1});
    const float fade =
        left ? (80 + 120 * std::clamp((t - 2) / 5, 0., 1.) - 200 * std::clamp(t - 9, 0., 1.)) / 900
             : .075;
    const float sine = std::sin(reach), cosine = std::cos(reach);
    const float ax = left ? 1.01f : -490.f / 1280, ay = left ? -.01f : -242.f / 960;
    const float light = exposure(t);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t k) {
      float d = sine * (x / w - ax) * w / h + cosine * (1 - y / h - ay);
      float alpha = (1 - smoothStep(-fade * .5f, fade * .5f, d)) * light;
      auto grain = plate.size.sample(dust, x / w, y / h);
      const auto c = readColor(work_, k);
      for (int i = 0; i < 4; ++i) grain[i] += alpha * c[i] * (1 - grain[i] / 255);
      return grain;
    });
  }
  static float scaleAt(double t, bool front) {
    constexpr float start[] = {1, .99, .96, .95};
    constexpr float end[] = {.88, .885, .915, .94, .99, 1};
    if (front && t >= 3) return .95 - .08 * ease((t - 3) / 2, {1. / 6, 1. / 6, .703305424, 1});
    const auto* values = front ? start : end;
    const double a = std::clamp(t - (front ? 0 : 32), 0., front ? 3. : 5.);
    int i = std::min(int(a), front ? 2 : 4);
    return std::lerp(values[i], values[i + 1], float(a - i));
  }

  static void resize(const Sampler& old, Pixels src, const Sampler& next, Output dst) {
    ae::parallelPass(next, dst, [&](float x, float y, std::size_t) {
      return old.sample(src, x / next.width, y / next.height);
    });
  }

  void panorama(const Sampler& image, ae::MediaArchive& archive, Texture& plate, Texture& second,
                Pixels a, Pixels b, Output out, double p) {
    const int frame = int(std::ceil(p * 40));
    const bool front = p < .65;
    const float w = image.width, h = image.height;
    const bool vertical = w <= h;
    const auto mask = archive.fetch(plate, std::min(frame, 39));
    const auto light = archive.fetch(second, int(p * 30));
    const double t = 37 * (frame / 40. + (front ? .0226 : .087));
    const double m = t + (front ? .012 * 37 : 0);
    const auto linear = [](double v) { return std::clamp(v, 0., 1.); };
    float dx = front ? (m < 21 ? 7 * ease((m - 3) / 18, {.326509, 0, .833333, .833333})
                               : 7 - 19 * linear((m - 21) / 4)) /
                           640
                     : 0;
    float dy = front ? 475.672245748 / 480 * linear((m - 21) / 4)
                     : 898. / 480 * (1 - ease((m - 29) / 5, {.166667, .166667, .48, 1}));
    const float ax = vertical ? -dy : (front ? -dx : dx), ay = vertical ? -dx : dy;
    float angle =
        front ? (-.5 * linear(t - 20) + 10.5 * linear((t - 21) / 3)) : (-9 + 9 * linear((t - 32) / 4));
    if (!vertical || !front) angle = -angle;
    const float scale = scaleAt(t, front);
    const float sine = std::sin(angle * rad) / scale, cosine = std::cos(angle * rad) / scale;
    float radius = front ? 80 * linear((t - 21) / 3) : 80 * (1 - linear((37 * frame / 40. - 29) / 6));
    float aspect = w / h;
    float sx = 1, sy = 1;
    if (aspect >= 1.7f) {
      sx = 1 / .72f;
      sy = .82f;
    } else if (aspect >= 1.3f)
      sx = 1 / .76f;
    else if (aspect > 1)
      sx = 1 / .82f;
    else if (aspect <= .57f) {
      sx = 1 / .94f;
      sy = 1 / .92f;
    } else if (aspect <= .75f)
      sy = 1 / .76f;
    else if (aspect < 1)
      sy = 1 / .8f;
    else
      sy = 1 / .9f;
    Sampler reduced(std::max(1, int(w * .7f)), std::max(1, int(h * .7f)));
    const auto& stage = reduced;
    source_.resize(stage.width * stage.height * 4);
    work_.resize(source_.size());
    ae::parallelPass(stage, source_, [&](float x, float y, std::size_t) {
      const float u = x / stage.width - .5f, v = .5f - y / stage.height;
      auto c = image.sample(frame < 28 ? a : b, .5f + ax + cosine * u + sine * v / aspect,
                            .5f - ay + sine * u * aspect - cosine * v);
      const auto layer = ae::quantize(plate.size.sample(mask, .5f + sx * (vertical ? v : .75f * u),
                                                        .5f + sy * (vertical ? .75f * u : -v)));
      const auto grain = ae::quantize(second.size.sample(light, .5f + .75f * u, .5f - v));
      for (int i = 0; i < 3; ++i) {
        c[i] = std::lerp(c[i], layer[i], layer[3] / 255);
        c[i] += grain[i] * (1 - c[i] / 255);
      }
      c[3] = 255;
      return c;
    });
    if (vertical && radius >= 1) {
      blur(stage, source_, work_, radius, 6);
      resize(stage, work_, image, out);
    } else {
      if (radius < 1) return resize(stage, source_, image, out);
      expandBlur(stage, source_, image, out, radius);
    }
  }
};
}  // namespace qcut::transitions
