#pragma once

#include "ae-archive.hpp"
#include "ae-transform.hpp"
#include "sequence-spark-field.hpp"
#include "sequence-pipeline.hpp"
#include "sequence-light-blur.hpp"
#include <optional>

namespace qcut::transitions {
class BoxGlow {
  using Texture = ae::MediaArchive::Texture;
  std::optional<Texture> palette_;
  double intervals_;
  std::vector<std::uint8_t> sparks_;
  using Frame = std::vector<std::uint8_t>;
  std::array<Frame, 6> beams_;
  Frame feather_, light_;
  SparkField::ActiveRows active_;

  static float scatter(float x, float y, const Sampler& half, float progress) {
    const float u = 4 * x - 10, v = 4 * y - 10;
    // Fold the scale first. Reordering this product changes the lit cells.
    constexpr float cell = .05f * 1324.518f;
    const auto frac = ae::Turbulence::fraction;
    const float a = frac(std::floor(u * 20) * cell);
    const float b = frac(std::floor(v * 20) * cell);
    const float h = std::fma(b, a + 22.541f, a * (b + 22.541f));
    if (frac(((a + h) + (b + h)) * (b + h)) > .05f) return 0;
    const float pitch = 7.2f / std::min(half.width, half.height);
    const float dx = (u * 8 - 3.5f) * pitch * half.width;
    const float dy = (v * 8 - 3.5f) * pitch * half.height;
    const auto base = SparkField::noise(dx, dy, 4 * progress);
    const auto fine = SparkField::noise(dx / .56f, dy / .56f, 4 * progress);
    const float z = .45f + (base + .6f * fine) / 3.2f;
    return smoothStep(.2f, 1, .5f + 7 * (z - .5f));
  }

  float paletteTime(double p) const {
    if (intervals_ < 1) return p / 6;
    // The palette holds the first rendered sample of each of 25 ticks.
    // Frame zero is a passthrough, including on even-length windows.
    const double frame = std::round(p * intervals_);
    const double tick = std::floor(25 * frame / intervals_);
    const double first = std::max(1., std::ceil(tick * intervals_ / 25));
    return std::round(first / intervals_ * 1e6) / 6e6;
  }

  void select(const Sampler& im, Pixels src, const Sampler& half, double p, float threshold) {
    const float time = paletteTime(p);
    const float step = std::min(im.width, im.height) / 90.f;
    sparks_.resize(half.width * half.height * 4);
    ae::parallelPass(half, sparks_, [&](float x, float y, std::size_t) {
      const float u = x / half.width, v = y / half.height;
      float f = scatter(u, 1 - v, half, p);
      if (f <= 0) return Color{};
      auto sample = [&](float x, float y) { return sequence::sample(im, src, x, y); };
      auto c = sample(u, v);
      f *= SparkField::isolate(c, threshold);
      if (f <= 0) return Color{};
      for (int dx : {-1, 1})
        for (int dy : {-1, 1})
          f *= 1 - SparkField::isolate(sample(u + dx * .021f, v + dy * .0087f), .8f);
      if (f <= 0) return Color{};
      float total = 1, mean = SparkField::gray(c);
      for (int k = 1; k <= 8; ++k) {
        const float w = std::exp(-.03125f * k * k);
        for (int d : {-1, 1})
          mean += w * (SparkField::gray(sample(u + d * k * step / im.width, v)) +
                       SparkField::gray(sample(u, v + d * k * step / im.height)));
        total += 4 * w;
      }
      f *= smoothStep(.1f, .3f, SparkField::gray(c) - mean / total);
      const auto dot = sequence::sample(palette_->size, palette_->pixels, ae::mirror(u + time),
                                        ae::mirror(1 - v + time));
      for (int j = 0; j < 3; ++j) c[j] = f * (1.5f * (dot[j] + .05f * 255) - .5f * c[j]);
      return c;
    });
  }

  using Levels = std::array<Sampler, 6>;

  static Levels sizes(const Sampler& im) {
    const auto scale = [&](float f) {
      return Sampler(std::max<std::size_t>(1, im.width * f),
                     std::max<std::size_t>(1, im.height * f));
    };
    return {scale(.5f), scale(.4f), scale(.3f), scale(.25f), scale(.2f), scale(.2f)};
  }

  void blur(const Sampler& src, Pixels pixels, const Sampler& dst, Frame& out,
            bool horizontal, int count, float scale, bool soft) {
    out.resize(4 * dst.width * dst.height);
    const float step = scale * std::min(dst.width, dst.height) / 360;
    const float dx = horizontal ? step : 0, dy = horizontal ? 0 : step;
    active_.build(src, pixels, dst, count * dx + 1, count * dy + 1);
    std::array<float, 64> weights{};
    float norm = 1;
    for (int k = 1; k < count; ++k) {
      const float t = soft ? k / 4.f : 4.f * k / count;
      weights[k] = std::exp(-.5f * t * t);
      norm += 2 * weights[k];
    }
    ae::parallelPass(dst, out, [&](float x, float y, std::size_t) {
      if (!active_.contains(x, y)) return Color{};
      auto sample = [&](int k) {
        return sequence::sample(src, pixels, (x + dx * k) / dst.width, (y + dy * k) / dst.height);
      };
      auto convert = [soft](float v) { return soft ? v : sequence::linearGlow(v); };
      const auto center = sample(0);
      auto sum = center;
      for (int j = 0; j < 3; ++j) sum[j] = convert(center[j]);
      // Accumulating differences keeps a flat or symmetric half-byte centered.
      // Early rounding in a dark beam is amplified by the next five levels.
      Color delta{};
      for (int k = 1; k < count; ++k) {
        const auto a = sample(-k), b = sample(k);
        for (int j = 0; j < 3; ++j)
          delta[j] += (convert(a[j]) + convert(b[j]) - 2 * sum[j]) * weights[k];
      }
      for (int j = 0; j < 3; ++j) {
        const float value = sum[j] + delta[j] / norm;
        if (delta[j] == 0) sum[j] = sequence::toByte(center[j] / 255);
        else if (soft) sum[j] = sequence::toByte(value / 255);
        else sum[j] = sequence::encodedGlow(value);
      }
      return sum;
    });
  }

  void composite(const Sampler& im, const Levels& levels, Output out, float adjust) {
    constexpr float boost[] = {3.75f, 3.75f, 2.5f, 2.5f, 2, 2};
    for (int i = 0; i < 6; ++i)
      active_.build(levels[i], beams_[i], im, 1, 1, i != 0);
    ae::parallelPass(im, out, [&](float x, float y, std::size_t i) {
      auto c = readColor(out, i);
      if (!active_.contains(x, y)) return c;
      Color shade{1, 1, 1, 1};
      for (int j = 0; j < 6; ++j) {
        const auto d = sequence::sample(levels[j], beams_[j], x / im.width, y / im.height);
        const float s = (2 - adjust) * boost[j] / 255;
        for (int k = 0; k < 3; ++k) shade[k] *= std::max(0.f, 1 - s * d[k]);
      }
      // Three successive screen blends per axis.
      for (int k = 0; k < 3; ++k)
        c[k] += (c[3] - c[k]) * (1 - shade[k] * shade[k] * shade[k]);
      return c;
    });
  }
 public:
  explicit BoxGlow(ae::MediaArchive& archive, double step = 0)
      : intervals_(step > 0 ? std::round(1 / step) : 0) {
    if (!archive.hasNextTexture()) return;
    palette_.emplace(archive.readTexture());
    ae::checkMedia(palette_->frames.size() == 1);
  }

  void render(const Sampler& im, ae::MediaArchive& archive, Output out, double p, float exposure) {
    if (!palette_) return;
    archive.fetch(*palette_, 0);
    const Sampler half(std::max<std::size_t>(1, im.width / 2), std::max<std::size_t>(1, im.height / 2));
    const float f = exposure < .05f ? 4 * exposure : .2f + (exposure - .05f) * (.8f / .95f);
    select(im, out, half, p, 1 - .5f * f);
    const float adjust = .18f * (1 - std::pow(std::abs(p * 2 - 1), 3));
    blur(half, sparks_, im, feather_, true, 8, .35f, true);
    blur(im, feather_, half, light_, false, 8, .35f, true);
    for (const bool horizontal : {true, false}) {
      const auto levels = sizes(im);
      for (int j = 0; j < 6; ++j) {
        const auto& src = j == 0 ? half : levels[j - 1];
        const auto& pixels = j == 0 ? light_ : beams_[j - 1];
        const float stretch = 1.f + .5f * (j / 2);
        blur(src, pixels, levels[j], beams_[j], horizontal, 2 << j, adjust * stretch, false);
      }
      composite(im, levels, out, adjust);
    }
  }
};
}  // namespace qcut::transitions
