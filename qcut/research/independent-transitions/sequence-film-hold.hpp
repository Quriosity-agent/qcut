#pragma once

#include "ae-archive.hpp"
#include "ae-raster.hpp"
#include "ae-blend.hpp"
#include "sequence-curve.hpp"
#include "sequence-light-blur.hpp"
#include "sequence-films.hpp"

namespace qcut::transitions {

class FilmHold {
  using Texture = ae::MediaArchive::Texture;
  using Buffer = std::vector<std::uint8_t>;
  Texture grade_, flash_;
  Buffer held_, buffer_, scratch_, noise_;

  Buffer mono_, edges_, temp_;
  void lightEdges(const Sampler& im, Pixels frame) {
    for (auto* buf : {&mono_, &edges_, &temp_}) buf->resize(frame.size());
    ae::parallelPass(im, mono_, [&](float, float, std::size_t i) {
      auto c = readColor(frame, i);
      for (int k = 0; k < 3; k++) c[k] = 255 * std::pow(c[k] / (255 * 1.6f), 1 / 1.49f);
      return c;
    });
    float h = std::min(im.width, im.height) / 1000.f;
    ae::parallelPass(im, edges_, [&](float x, float y, std::size_t) {
      Color dx{}, dy{};
      for (int j = -1; j <= 1; j++)
        for (int k = -1; k <= 1; k++) {
          if (!k && !j) continue;
          auto c = sequence::sampleXY(im, mono_, x + k * h, y + j * h);
          for (int l = 0; l < 3; l++) {
            dx[l] += c[l] * k * (j ? 1 : 2);
            dy[l] += c[l] * j * (k ? 1 : 2);
          }
        }
      auto grad = [&](int k) { return std::sqrt(dx[k] * dx[k] + dy[k] * dy[k]); };
      return Color{116, 53, 25, .298f * grad(0) + .588f * grad(1) + .114f * grad(2)};
    });
    sequenceLightBlur(im, edges_, temp_, 2, false, true, 2, 1.02f);
    sequenceLightBlur(im, temp_, edges_, 2, true, true, 2, 1.02f);
  }

  static float grain(float u, float v) {
    auto frac = [](float x) { return x - std::floor(x); };
    const float x = frac(u * 1324.518f), y = frac(v * 1324.518f);
    const float d = std::fma(y, x + 22.222f, x * (y + 22.222f));
    return frac((x + d + (y + d)) * (y + d));
  }

  void prepareNoise(const Sampler& im) {
    if (!noise_.empty()) return;
    ae::RasterGrid grid(im);
    noise_.resize(im.width * im.height);
    for (std::size_t y = 0; y < im.height; y++)
      for (std::size_t x = 0; x < im.width; x++) {
        auto uv = grid.seed(x, y, false);
        noise_[y * im.width + x] = std::nearbyint(grain(uv.u, uv.v) * 255);
      }
  }

 public:
  FilmHold(ae::MediaArchive& archive, const Texture& film)
      : grade_(archive.readTexture()), flash_(archive.readTexture()) {
    for (auto* c : {&grade_, &flash_})
      ae::checkMedia(c->size.width == 512 && c->size.height == 512 && c->frames.size() == 1);
    ae::checkMedia(film.size.width == 600 && film.size.height == 600);
  }

  void render(const Sampler& im, ae::MediaArchive& archive, Texture& film, Pixels a, Pixels b,
              Output out, double p) {
    const double f = p * 29;
    // Short cuts can miss the capture interval. The film then exposes a black plate.
    if (f < 2) {
      held_.assign(a.begin(), a.end());
      edges_.clear();
    } else if (held_.empty() && f < 21) {
      held_.resize(a.size());
    }
    Pixels src = f < 21 ? Pixels(held_) : b;
    const bool exposed = f < 1.8 || (f >= 2.7 && f < 4.5) || (f >= 26 && f < 28);
    const bool gray = f >= 5 && f < 27;
    const bool noisy = f >= 5 && f < 28;
    const int streak = f >= 2.7 && f < 4.5 ? 20 : f >= 26 && f < 28 ? 6 : 0;
    const int defocus =
        f >= 21 && f < 25
            ? int(20 * (1 - scriptedSequenceCurve((f - 21) / 4, {.166666667, .091666667, .39, 1})))
            : 0;
    if (defocus) {
      buffer_.resize(out.size());
      scratch_.resize(out.size());
      sequenceLightBlur(im, src, buffer_, defocus, false, true, 3, 1.02f);
      sequenceLightBlur(im, buffer_, scratch_, defocus, true, true, 3, 1.02f);
      src = scratch_;
    }
    auto filter = [&](Texture& cube, Buffer& dest) {
      archive.fetch(cube, 0);
      dest.resize(out.size());
      ae::parallelPass(im, dest, [&](float, float, std::size_t i) {
        return SequenceFilms::tint(cube.size, cube.pixels, readColor(src, i), 1, true);
      });
      src = dest;
    };
    // The closing flash blurs the desaturated capture before applying exposure.
    if (gray) filter(grade_, buffer_);
    if (streak) {
      scratch_.resize(out.size());
      sequenceLightBlur(im, src, scratch_, streak, false, true, 3, 1.02f);
      src = scratch_;
    }
    if (exposed) filter(flash_, buffer_);
    if (noisy) prepareNoise(im);
    archive.fetch(film, int(f));
    if (gray && (f >= 21 || edges_.empty())) lightEdges(im, src);
    float side = std::max(im.width, im.height);
    ae::parallelPass(im, out, [&](float x, float y, std::size_t i) {
      auto c = readColor(src, i);
      if (gray) {
        for (int j = 0; j < 3; j++) c[j] += std::max(0.f, edges_[i + j] - c[j]) * edges_[i + 3] / 255;
        c = ae::quantize(c);
      }
      auto mark = sequence::sample(film.size, film.pixels, x / side, 1 - (im.height - y) / side);
      for (int k = 0; k < 3; ++k)
        c[k] = sequence::toByte(1 - (1 - c[k] / 255) * (1 - mark[k] / 255));
      c[3] = 255;
      if (noisy) {
        const float value = (smoothStep(0, 1, noise_[i / 4] / 255.f) - .5f) * 38.25f;
        for (float& k : c) k += value;
        c = ae::quantize(c);
      }
      return c;
    });
  }
};
}  // namespace qcut::transitions
