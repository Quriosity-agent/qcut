#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-grade-atlas.hpp"
#include "ae-transform.hpp"
#include "sequence-curve.hpp"
#include "sequence-color-cube.hpp"
#include "sequence-light-blur.hpp"

namespace qcut::transitions {
class Spotlight {
  using Texture = ae::MediaArchive::Texture;
  Texture beam_, opening_, curtain_, bend_, filter_, atlas_, tonal_, contrast_;
  std::vector<std::uint8_t> input_, lit_, warp_, cube_;
  const Sampler cubeSize_{289, 17};

  struct Motion {
    float scale, anchor, x, y, grade, refraction, bend;
    int smear, diffuse;
    explicit Motion(double t) {
      auto ease = [&](int a, int b, double x1, double x2, double y1 = 0, double y2 = 1) {
        return sequenceCurve((t - a) / (b - a), {x1, y1, x2, y2}, 11);
      };
      const bool first = t < 36;
      scale =
          first ? 1 + .49 * ease(22, 36, 1, .4562036) : 1.79 - .79 * ease(36, 56, .0527691, .1099791);
      anchor = first ? .5 + 77. / 1280 * ease(22, 36, 1, .960210)
                     : .5 - 107. / 1280 * (1 - ease(36, 56, 1. / 3, 2. / 3));
      // Sample the incoming camera path by arc length, including its subpixel horizontal excursion.
      const auto point = [](double u) {
        return ae::Point<2>{ae::cubic(0, 1, 2, 0, u), ae::cubic(198, 198, 0, 0, u)};
      };
      static const auto length = [point] {
        std::array<double, 129> l{};
        for (int i = 1; i <= 128; ++i) {
          const auto a = point((i - 1) / 128.), b = point(i / 128.);
          l[i] = l[i - 1] + std::hypot(a[0] - b[0], a[1] - b[1]);
        }
        return l;
      }();
      const double pos = length.back() * ease(36, 56, .02503587, 0, 0, 198.08099 / length.back());
      const int right =
          std::clamp<int>(std::upper_bound(length.begin(), length.end(), pos) - length.begin(), 1, 128);
      const double u =
          (right - 1 + (pos - length[right - 1]) / (length[right] - length[right - 1])) / 128;
      x = first ? 0 : point(u)[0];
      y = first ? 0 : point(u)[1] / 1280;
      grade = t < 36 ? ease(26, 36, .8336205, .66666667) : 1 - ease(36, 53, 1. / 3, 0);
      bend = 10 * (t < 36 ? ease(31, 36, .83501672, 2. / 3) : 1 - ease(36, 46, .0783903, .0831895));
      const float sharp = t < 28   ? 50
                          : t < 33 ? 53 + 24 * ease(28, 33, 1, .853017, 0, 1.076529)
                          : t < 36 ? 77 - 2 * ease(33, 36, 1. / 3, 2. / 3, 1.142578, -8.841363)
                          : t < 40 ? 75 - 33 * ease(36, 40, 1. / 3, 2. / 3, .795262, 1)
                                   : 42 + 8 * ease(40, 47, .0783903, .0831895);
      refraction = (sharp - 50) * .0028f;
      constexpr int holds[]{0, 8, 0, 5, 0, 0, 0, 0, 0, 0, 10, 0, 0, 25, 53, 48, 90};
      const float streak = t < 33   ? holds[std::max(0, int(t) - 16)]
                           : t < 34 ? 100 - 20 * ease(33, 34, .34059, .703305, .109916)
                           : t < 36 ? 80 + 20 * ease(34, 36, 1. / 3, 2. / 3)
                           : t < 38 ? 100 - 73 * ease(36, 38, 1. / 3, 2. / 3)
                           : t < 39 ? 27 + 3 * ease(38, 39, 1. / 3, 5. / 6)
                           : t < 42 ? 30
                           : t < 46 ? 5
                           : t < 48 ? 10
                           : t < 52 ? 0
                                    : 5 * (1 - ease(52, 56, 1. / 6, 5. / 6, 1. / 6, 5. / 6));
      smear = int(1.2f * streak);
      diffuse = t < 30   ? 0
                : t < 31 ? 4
                : t < 32 ? 8
                : t < 33 ? 15
                : t < 34 ? int(26 - 6 * ease(33, 34, .354335, .731312, -.161613))
                : t < 38 ? 20
                         : int(20 * (1 - ease(38, 42, 1. / 3, 5. / 6)));
    }
  };

  void prepareCube(float strength) {
    cube_.resize(289 * 17 * 4);
    ae::parallelPass(cubeSize_, cube_, [&](float x, float y, std::size_t) {
      Color color{(y - .5f) * 255 / 16, float(int(x) / 17) * 255 / 16, float(int(x) % 17) * 255 / 16,
                  255};
      const auto apply = [&](int row, float amount) {
        if (std::abs(amount * strength) > .01f)
          color = ae::gradeAtlas(atlas_.pixels, color, row, amount * strength);
      };
      apply(0, .2f);
      apply(1, .11f);
      apply(7, -.08f);
      apply(4, .14f);
      apply(8, .03f);
      apply(6, .17f);
      color = ae::quantize(color);
      const float v = std::max({color[0], color[1], color[2]});
      const float light = tonal_.size.sample(tonal_.pixels, v / 255, .14f * strength)[0];
      const float gain = v > 0 ? std::lerp(1.f, light / v, std::max(0.f, 1 - v / 229.5f)) : 0;
      for (int j = 0; j < 3; ++j)
        color[j] = contrast_.size.sample(contrast_.pixels, color[j] * gain / 255, .14f * strength)[0];
      return color;
    });
  }

  Color tone(Color c) const {
    const float k = 16 / std::max(1.f, c[3]), z = c[1] * k;
    auto slice = [&](int i) {
      return cubeSize_.sampleXY(cube_, i * 17 + .5f + c[2] * k, .5f + c[0] * k);
    };
    const auto p = mixColor(slice(int(z)), slice(int(std::ceil(z))), z - int(z));
    for (int j = 0; j < 3; ++j) c[j] = std::min(c[3], p[j]);
    return c;
  }

  static Color add(Color image, Color extra) {
    for (int j = 0; j < 3; ++j) image[j] = std::min(image[3], image[j] + extra[j] * image[3] / 255);
    return image;
  }
  static void valid(const Texture& t, unsigned size, unsigned count = 1) {
    ae::checkMedia(t.size.width == size && t.size.height == size && t.frames.size() == count);
  }

 public:
  Spotlight(ae::MediaArchive& archive, const Texture& dust)
      : beam_(archive.readTexture()),
        opening_(archive.readTexture()),
        curtain_(archive.readTexture()),
        bend_(archive.readTexture()),
        filter_(archive.readTexture()),
        atlas_(archive.readTexture()),
        tonal_(archive.readTexture()),
        contrast_(archive.readTexture()) {
    valid(dust, 800, 42);
    valid(beam_, 600, 42);
    valid(opening_, 500, 40);
    valid(curtain_, 400, 42);
    valid(bend_, 500, 15);
    valid(filter_, 512, 19);
    ae::checkMedia(atlas_.size.width == 289 && atlas_.size.height == 374 && atlas_.frames.size() == 1);
    for (const auto* t : {&tonal_, &contrast_})
      ae::checkMedia(t->size.width == 256 && t->size.height == 100 && t->frames.size() == 1);
  }
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& dust, Pixels a, Pixels b,
              Output out, double progress) {
    const double t = 16.003 + 42 * progress;
    const int id = std::clamp(int(t) - 16, 0, 41);
    const Motion effect(t);
    const auto spot = archive.fetch(beam_, id), mask = archive.fetch(opening_, std::min(id, 39));
    const auto shade = archive.fetch(curtain_, id),
               displacement = archive.fetch(bend_, std::clamp(id - 15, 0, 14));
    const auto lut = archive.fetch(filter_, std::clamp(id - 12, 0, 18));
    const auto particles = archive.fetch(dust, id);
    archive.fetch(atlas_, 0);
    archive.fetch(tonal_, 0);
    archive.fetch(contrast_, 0);
    prepareCube(effect.grade);
    const auto src = t < 36 ? a : b;
    const Sampler plane(image.width, std::min<std::size_t>(16384, image.height * 6 / 5));
    const float aspect = float(image.width) / image.height, width = 1280 * aspect,
                square = std::max(1280.f, width);
    const std::size_t bytes = plane.width * plane.height * 4;
    input_.resize(bytes);
    lit_.resize(bytes);
    warp_.resize(bytes);
    const auto squareUV = [&](float u, float v) {
      return ae::UV{.5f + (u - .5f) * width / square, .5f + (v - .5f) * 1536 / square};
    };
    // The color and refraction passes use the expanded canvas. Their intermediate
    // render targets, including the separable blur, keep the original height.
    const auto fit = [&](const Sampler& from, Pixels pixels, const Sampler& to, Output target) {
      ae::parallelPass(to, target, [&](float x, float y, std::size_t) {
        return from.sampleXY(pixels, x, y * from.height / to.height);
      });
    };
    ae::parallelPass(plane, input_, [&](float x, float y, std::size_t) {
      const float u = .5f + (x / plane.width - .5f + effect.x / width) / effect.scale;
      const float v = effect.anchor + ((y / plane.height - .5f) * 1.2f + effect.y) / effect.scale;
      return ae::texture(image, src, {ae::mirror(u), ae::mirror(v)});
    });
    ae::parallelPass(image, warp_, [&](float x, float y, std::size_t) {
      return tone(plane.sampleXY(input_, x, y * plane.height / image.height));
    });
    ae::parallelPass(plane, input_, [&](float x, float y, std::size_t) {
      return image.sampleXY(warp_, x, y * image.height / plane.height);
    });
    ae::parallelPass(plane, lit_, [&](float x, float y, std::size_t) {
      const float u = x / plane.width, v = y / plane.height;
      const auto uv = squareUV(u, v);
      const float d = 15 * (1 - ae::texture(opening_.size, mask, uv)[3] / 255);
      auto c = ae::texture(plane, input_,
                           {ae::mirror(u - (u > .5f   ? 1
                                            : u < .5f ? -1
                                                      : 0) *
                                               d / width),
                            ae::mirror(v - d / 1280)});
      if (id < 40) c = add(c, ae::texture(beam_.size, spot, uv));
      if (id >= 12 && id < 31) c = sequenceColorCube(lut, c, 1, true);
      auto overlay = ae::texture(curtain_.size, shade, uv);
      for (int i = 0; i < 4; ++i) c[i] = overlay[i] + (1 - overlay[3] / 255) * c[i];
      return c;
    });
    fit(plane, lit_, image, warp_);
    ae::parallelPass(plane, input_, [&](float x, float y, std::size_t) {
      auto c = image.sampleXY(warp_, x, y * image.height / plane.height);
      if (effect.refraction != 0) {
        const float v = y / plane.height, shift = effect.refraction * v * (1 - v) * plane.height;
        auto r = image.sampleXY(warp_, x, (y - shift) * image.height / plane.height),
             b = image.sampleXY(warp_, x, (y + shift) * image.height / plane.height);
        c[3] = (c[3] + r[3] + b[3]) / 3;
        c[0] = std::min(c[3], r[0]);
        c[1] = std::min(c[3], c[1]);
        c[2] = std::min(c[3], b[2]);
      }
      return c;
    });
    ae::parallelPass(plane, warp_, [&](float x, float y, std::size_t i) {
      if (effect.bend == 0) return readColor(input_, i);
      const float u = x / plane.width, v = y / plane.height;
      auto uv = squareUV(u, v);
      const float g =
          ae::texture(bend_.size, displacement, {ae::mirror(uv.u), ae::mirror(uv.v)})[1] / 255;
      return ae::texture(plane, input_, {u, ae::mirror(v - (1 + 2 * g) * effect.bend / 1536)});
    });
    sequenceLightBlur(plane, warp_, input_, effect.smear, true, false);
    fit(plane, input_, image, lit_);
    sequenceLightBlur(image, lit_, warp_, effect.diffuse, false, true);
    fit(image, warp_, plane, input_);
    sequenceLightBlur(plane, input_, lit_, effect.diffuse, true, true);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float u = x / image.width, v = .5f + (y / image.height - .5f) / 1.2f;
      return add(ae::texture(plane, lit_, {u, v}), ae::texture(dust.size, particles, squareUV(u, v)));
    });
  }
};
}  // namespace qcut::transitions
