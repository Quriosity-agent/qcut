#pragma once

#include "ae-archive.hpp"
#include "sequence-pipeline.hpp"
#include <memory>

namespace qcut::transitions {

class SequenceStar {
  std::vector<std::uint8_t> mix_, blurred_;
  struct Plane {
    const Sampler& s;
    Pixels pixels;
    Color sample(float x, float y) const {
      return s.sampleXY(pixels, sequencePixel(x, 0, 0, 1), sequencePixel(y, 0, 0, 1));
    }
  };
  static Color screen(Color color, Color plate, float strength) {
    for (int c = 0; c < 3; ++c) {
      const float base = color[c] / (color[3] + .0255f);
      const float effect = plate[c] * strength / (plate[3] * strength + .0255f);
      color[c] = (base + (1 - base) * effect * plate[3] * strength / 255) * color[3];
    }
    return color;
  }

  static void blur(Plane from, const Sampler& to, Output output, float dx, float dy) {
    constexpr std::array<float, 9> weights = {20, 19, 17, 15, 13, 11, 8, 5, 2};
    ae::parallelPass(to, output, [&](float x, float y, std::size_t) {
      x = x * from.s.width / to.width;
      y = y * from.s.height / to.height;
      auto color = from.sample(x, y);
      for (float& c : color) c *= weights[0];
      for (int i = 1; i <= 8; ++i) {
        const auto a = from.sample(x - dx * i, y - dy * i), b = from.sample(x + dx * i, y + dy * i);
        for (int c = 0; c < 4; ++c) color[c] += (a[c] + b[c]) * weights[i];
      }
      for (float& c : color) c /= 200;
      return color;
    });
  }

  struct Point {
    float x, y;
    Point rotated() const { return {.309f * x + .951f * y, .309f * y - .951f * x}; }
  };
  using Aperture = std::vector<Point>;

#ifdef QCUT_METAL_SEQUENCE_STAR
  struct Textures;
  std::shared_ptr<Textures> textures_;
  bool blurMetal(const Sampler& image, const Sampler& work, float dx, float dy,
                 const Aperture& offsets, bool reverse = false);
#endif

  // Five triangular arms each contain 30 samples. Only the center is shared.
  static Aperture star(float dx, float dy) {
    Aperture result(151);
    std::size_t n = 1;
    Point axis = {0, 1}, left = {-.588f, .809f}, right = {.588f, .809f};
    for (int arm = 0; arm < 5; ++arm) {
      axis = axis.rotated();
      left = left.rotated();
      right = right.rotated();
      for (int i = 0; i <= 5; ++i) {
        auto add = [&](int j, Point flank) {
          result[n++] = {-dx * (axis.x * i + flank.x * j * .5f),
                         dy * (axis.y * i + flank.y * j * .5f)};
        };
        for (int j = (i == 0); j <= 5 - i; ++j) add(j, left);
        for (int j = 1; i > 0 && j <= 5 - i; ++j) add(j, right);
      }
    }
    return result;
  }
  static Color aperture(Plane source, float x, float y, const Aperture& offsets) {
    Color sum{}, weights{};
    for (auto tap : offsets) {
      const auto color = source.sample(x + tap.x, y + tap.y);
      for (int c = 0; c < 3; ++c) {
        const float v = color[c] / 255, v2 = v * v, v4 = v2 * v2;
        const float weight = .4f + 539.35f * v4 * v4 * v;
        weights[c] += weight;
        sum[c] += weight * color[c];
      }
    }
    for (int c = 0; c < 3; ++c) sum[c] /= weights[c];
    sum[3] = source.sample(x, y)[3];
    return sum;
  }

  static Aperture lobes(float intensity, float dx, float dy) {
    Aperture taps;
    taps.push_back({0, 0});
    const float radius2 = 75 * std::min(1.f, std::sqrt(2 * intensity));
    auto add = [&](float x, float y) { taps.push_back({-dx * x, dy * y}); };
    auto center = [](float x) { return 2.3f * std::sqrt(std::abs(x)) - 1.5f; };
    const auto column = [&](float x) {
      for (float y = -8; y < 11; y += 1.5f) {
        const float v = y - center(x);
        if (x * x + v * v <= radius2) add(x, y);
      }
    };
    for (float x : {-9.f, -8.5f, 8.f, 8.5f}) column(x);
    for (float x = -9; x < 9; x += 1.5f) column(x);
    for (float x = -9; x < 9; x += .5f)
      if (x * x <= radius2) add(x, center(x) + std::sqrt(radius2 - x * x));
    for (float x = -9.25f; x < 9.5f; x += .75f)
      if (x * x <= radius2)
        add(x, center(x) - std::sqrt(radius2 - x * x) + .7f * smoothStep(1.3f, 0, std::abs(x)));
    return taps;
  }
  static Color grade(Color v, Plane lut, float strength) {
    const float g = 63 / (v[3] + .0255f);
    const float b = v[2] * g;
    auto sample = [&](int layer) {
      return lut.sample(64 * (layer % 8) + v[0] * g + .5f, 64 * (layer / 8) + v[1] * g + .5f);
    };
    auto color = mixColor(sample(int(b)), sample(int(std::ceil(b))), b - int(b));
    for (int k = 0; k < 3; ++k)
      v[k] = v[3] * std::lerp(v[k] / (v[3] + .0255f), color[k] / 255, strength);
    return v;
  }

 public:
  void heart(const Sampler& image, ae::MediaArchive& archive, ae::MediaArchive::Texture& plate,
             ae::MediaArchive::Texture& cube, Pixels a, Pixels b, Output out, double p) {
    const float strength = 1 - std::abs(2 * p - 1), cross = std::clamp(2 * p - .5, 0., 1.);
    const Plane overlay{plate.size, archive.fetch(plate, int(p * 43.99))};
    ae::checkMedia(cube.size.width == 512 && cube.size.height == 512);
    const Plane lut{cube.size, archive.fetch(cube, 0)};
    const bool wide = float(image.width) / image.height >= 7.f / 6;
    const float span = std::max(float(wide ? image.height : image.width),
                                float(wide ? image.width : image.height) * .5625f);
    // The heart pass scatters first, then blurs. Its reduced target starts after 15%.
    const double resize = (p > .15 && p < .85) ? .7 : 1.;
    const Sampler work(std::max(1, int(image.width * resize)),
                       std::max(1, int(image.height * resize)));
    mix_.resize(out.size());
    ae::parallelPass(image, mix_, [&](float x, float y, std::size_t i) {
      x -= image.width * .5f;
      y -= image.height * .5f;
      const auto sprite =
          overlay.sample(((wide ? -y : x) / span + .5f) * plate.size.width,
                         ((wide ? x : y) * .5625f / span + .5f) * plate.size.height);
      return mixColor(screen(readColor(a, i), sprite, strength * 1.3f),
                      screen(readColor(b, i), sprite, strength * 1.3f), cross);
    });
    const double norm = 1080. / std::min(image.width, image.height);
    const float d = 3.375f * strength;
    const auto offsets = lobes(strength, d * 1.35f * image.width / int(image.width * norm),
                               d * image.height / int(image.height * norm));
    const float dx = .2f * strength / std::min(720.f, 720.f * image.width / image.height),
                dy = .2f * strength / std::min(720.f, 720.f * image.height / image.width);
#ifdef QCUT_METAL_SEQUENCE_STAR
    if (!blurMetal(image, work, dx, dy, offsets, true))
#endif
    {
      blurred_.resize(out.size());
      ae::parallelPass(work, blurred_, [&](float x, float y, std::size_t) {
        return aperture({image, mix_}, x * image.width / work.width, y * image.height / work.height,
                        offsets);
      });
      blur({work, blurred_}, image, out, dx * work.width, 0);
      blur({image, out}, work, mix_, 0, dy * image.height);
    }
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      return grade(
          Plane{work, mix_}.sample(x * work.width / image.width, y * work.height / image.height),
          lut, .5f * strength);
    });
  }

  void render(const Sampler& image, ae::MediaArchive& archive, ae::MediaArchive::Texture& plate,
              Pixels a, Pixels b, Output out, double p) {
    const float strength = 1 - std::abs(2 * p - 1);
    const float cross = std::clamp(2 * p - .5, 0., 1.);
    // The render target truncates a double scale (90 * .7 becomes 62, not 63).
    const double scale = strength > .25f ? .7 : 1.;
    const Sampler work(std::max(1, int(image.width * scale)),
                       std::max(1, int(image.height * scale)));
    mix_.resize(work.width * work.height * 4);
    const Plane overlay{plate.size, archive.fetch(plate, int(p * 36) + 10)};
    const float span = std::max(float(image.width), image.height * .75f);
    ae::parallelPass(work, mix_, [&](float x, float y, std::size_t) {
      x = x * image.width / work.width;
      y = y * image.height / work.height;
      const auto light =
          overlay.sample(((x - image.width * .5f) / span + .5f) * plate.size.width,
                         ((y - image.height * .5f) * .75f / span + .5f) * plate.size.height);
      return mixColor(screen(Plane{image, a}.sample(x, y), light, strength * 2.8f),
                      screen(Plane{image, b}.sample(x, y), light, strength * 2.8f), cross);
    });
    const double pixel = 720. / std::min(image.width, image.height);
    const int w = int(image.width * pixel), h = int(image.height * pixel);
    const float radius = .4375f * std::sqrt(strength);
    const auto offsets =
        star(5.775f * strength * image.width / w, 5.775f * strength * image.height / h);
    const float dx = radius / w, dy = radius / h;
#ifdef QCUT_METAL_SEQUENCE_STAR
    if (!blurMetal(image, work, dx, dy, offsets))
#endif
    {
      blurred_.resize(out.size());
      blur({work, mix_}, image, out, dx * work.width, 0);
      blur({image, out}, image, blurred_, 0, dy * image.height);
      ae::parallelPass(work, mix_, [&](float x, float y, std::size_t) {
        return aperture({image, blurred_}, x * image.width / work.width,
                        y * image.height / work.height, offsets);
      });
    }
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      return Plane{work, mix_}.sample(x * work.width / image.width, y * work.height / image.height);
    });
  }
};
}  // namespace qcut::transitions
