#pragma once

#include "ae-archive.hpp"
#include "ae-transform.hpp"
#include "sequence-spark-field.hpp"
#include <optional>

namespace qcut::transitions {
class BoxGlow {
  using Texture = ae::MediaArchive::Texture;
  std::optional<Texture> palette_;
  std::vector<std::uint8_t> sparks_;
  std::vector<Color> halo_;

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
    const float z = (.5f + (base + .6f * fine) / 3.2f) * .95f;
    return smoothStep(.2f, 1, .5f + 7 * (z - .5f));
  }

  void select(const Sampler& im, Pixels src, const Sampler& half, float p, float threshold) {
    const float step = std::min(im.width, im.height) / 90.f;
    const float time = p / 6;
    sparks_.resize(half.width * half.height * 4);
    ae::parallelPass(half, sparks_, [&](float x, float y, std::size_t) {
      const float u = x / half.width, v = y / half.height;
      float f = scatter(u, 1 - v, half, p);
      if (f <= 0) return Color{};
      auto sample = [&](float x, float y) { return im.sample(src, x, y); };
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
      const auto dot =
          palette_->size.sample(palette_->pixels, ae::mirror(u + time), ae::mirror(v - time));
      for (int j = 0; j < 3; ++j) c[j] = f * (1.5f * (dot[j] + .05f * 255) - .5f * c[j]);
      return c;
    });
  }

  // Approximate the stacked glow passes with one normalized diffusion kernel.
  void diffuse(const Sampler& half) {
    const int w = half.width, h = half.height;
    const float sigma = std::clamp(std::min(w, h) / 120.f, .5f, 16.f);
    const int r = std::ceil(3 * sigma);
    std::array<float, 49> weights{};
    for (int i = 0; i <= r; ++i)
      weights[i] = std::exp(-.5f * i * i / (sigma * sigma)) / (2.506628f * sigma);
    halo_.assign(w * h, {});
    for (int y = 0; y < h; ++y)
      for (int x = 0; x < w; ++x) {
        const auto s = readColor(sparks_, 4 * (y * w + x));
        if (s[0] + s[1] + s[2] == 0) continue;
        for (int j = std::max(0, y - r); j <= std::min(h - 1, y + r); ++j)
          for (int i = std::max(0, x - r); i <= std::min(w - 1, x + r); ++i) {
            const float gain = 52 * weights[std::abs(i - x)] * weights[std::abs(j - y)];
            auto& a = halo_[j * w + i];
            for (int k = 0; k < 3; ++k) a[k] += gain * s[k];
          }
      }
    for (std::size_t i = 0; i < halo_.size(); ++i)
      for (int c = 0; c < 3; ++c) sparks_[4 * i + c] = std::nearbyint(std::min(255.f, halo_[i][c]));
  }

 public:
  explicit BoxGlow(ae::MediaArchive& archive) {
    if (!archive.hasNextTexture()) return;
    palette_.emplace(archive.readTexture());
    ae::checkMedia(palette_->frames.size() == 1);
  }

  void render(const Sampler& im, ae::MediaArchive& archive, Output out, float p, float exposure) {
    if (!palette_) return;
    archive.fetch(*palette_, 0);
    const Sampler half(std::max<std::size_t>(1, im.width / 2), std::max<std::size_t>(1, im.height / 2));
    const float f = exposure < .05f ? 4 * exposure : .2f + (exposure - .05f) * (.8f / .95f);
    select(im, out, half, p, 1 - .5f * f);
    diffuse(half);
    ae::parallelPass(im, out, [&](float x, float y, std::size_t i) {
      auto c = readColor(out, i);
      const auto light = half.sample(sparks_, x / im.width, y / im.height);
      for (int k = 0; k < 3; ++k) c[k] += (c[3] - c[k]) * light[k] / 255;
      return c;
    });
  }
};
}  // namespace qcut::transitions
