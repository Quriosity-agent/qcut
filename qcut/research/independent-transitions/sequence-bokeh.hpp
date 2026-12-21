#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"

namespace qcut::transitions {

class SequenceBokeh {
  using Texture = ae::MediaArchive::Texture;
  using Frame = std::vector<std::uint8_t>;
  struct Targets {
    Frame x, y;
  };
  Targets first_, second_;

  struct Tap {
    std::ptrdiff_t lo, hi;
    float mix;
  };
  static void pass(const Sampler& image, Pixels src, Output dst, float radius, bool horizontal) {
    constexpr float weights[] = {.133571f, .233308f, .135928f, .051383f, .012595f};
    constexpr float steps[] = {1.407333f, 3.294215f, 5.351806f, 7.302940f};
    // Each direction reuses a distinct target, with premultiplied source-over even at zero radius.
    const auto over = [&](Color c, std::size_t k) {
      if (c[3] < 255) {
        const float remaining = 1 - c[3] / 255;
        for (int i = 0; i < 4; ++i) c[i] += dst[k + i] * remaining;
      }
      return c;
    };
    if (!radius) {
      for (std::size_t k = 0; k < src.size(); k += 4) storeColor(dst, k, over(readColor(src, k), k));
      return;
    }
    const int size = horizontal ? image.width : image.height;
    const std::ptrdiff_t stride = horizontal ? 4 : 4 * image.width;
    std::vector<std::array<Tap, 8>> taps(size);
    for (int i = 0; i < size; ++i) {
      for (int j = 0; j < 8; ++j) {
        const float v = i + .5f + ((j & 1) ? -radius : radius) * steps[j / 2];
        float t = size - std::abs(size - std::fmod(std::abs(v), 2.f * size));
        if (t == size) t = 0;
        t = std::clamp(std::nearbyint(t * 256) / 256 - .5f, 0.f, float(size - 1));
        taps[i][j] = {(int(t) - i) * stride, (std::min(int(t) + 1, size - 1) - i) * stride,
                      t - int(t)};
      }
    }
    ae::parallelPass(image, dst, [&](float x, float y, std::size_t k) {
      const auto& row = taps[int(horizontal ? x : y)];
      auto sum = readColor(src, k);
      for (auto& v : sum) v *= weights[0];
      for (int j = 0; j < 8; ++j) {
        const auto tap = row[j];
        auto c = mixColor(readColor(src, k + tap.lo), readColor(src, k + tap.hi), tap.mix);
        for (int i = 0; i < 4; ++i) sum[i] += c[i] * weights[1 + j / 2];
      }
      return over(sum, k);
    });
  }

  Pixels blur(const Sampler& image, Pixels src, Targets& dst, float radius) {
    dst.x.resize(src.size());
    dst.y.resize(src.size());
    for (float r : {radius, radius * .5f, radius * .25f, radius * .125f}) {
      pass(image, src, dst.x, r, true);
      pass(image, dst.x, dst.y, r, false);
      src = dst.y;
    }
    return src;
  }

 public:
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate, Pixels a, Pixels b,
              Output out, double p) {
    const double t = p * 36;
    const auto overlay = archive.fetch(plate, std::min(35, int(t)));
    const float span = std::max(float(image.width), image.height * .75f);
    const float opacity = std::clamp((13 - t) / 7, 0., 1.);
    if (opacity > 0) a = blur(image, a, first_, (1 - opacity) * 26);
    b = blur(image, b, second_, 26 * std::clamp((22 - t) / 16, 0., 1.));
    ae::parallelPass(image, out, [&](float x, float y, std::size_t k) {
      const auto light = plate.size.sample(overlay, (x - image.width * .5f) / span + .5f,
                                           (y - image.height * .5f) * .75f / span + .5f);
      auto base = ae::normal(readColor(b, k), readColor(a, k), opacity);
      for (int i = 0; i < 3; ++i) {
        const float c = base[3] > 0 ? base[i] / base[3] : 0;
        base[i] = c * 255 + (1 - c) * light[i];
      }
      base[3] = 255;
      return base;
    });
  }
};

}  // namespace qcut::transitions
