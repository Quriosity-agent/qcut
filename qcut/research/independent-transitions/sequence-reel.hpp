#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-keyframes.hpp"
#include "ae-layers.hpp"

namespace qcut::transitions {

class SequenceReel {
  using Texture = ae::MediaArchive::Texture;
  struct Format {
    int frame;
    float scale, x, y;
  };
  static Format profile(float ratio) {
    if (ratio < .65625f) return {0, .5f, .42f, -.05f};
    if (ratio < .875f) return {1, .75f, .42f, -.06f};
    if (ratio < 7.f / 6) return {2, .76f, .42f, -.05f};
    if (ratio < 14.f / 9) return {3, .77f, .43f, -.05f};
    return {4, .79f, .45f, -.05f};
  }

  static double sample(double progress, ae::Easing curve) {
    if (progress <= 0 || progress >= 1) return std::clamp(progress, 0., 1.);
    double x = 0, y = 0;
    for (int i = 1; i <= 20; ++i) {
      double nx = ae::cubic(0, curve.x1, curve.x2, 1, i / 20.);
      double ny = ae::cubic(0, curve.y1, curve.y2, 1, i / 20.);
      if (progress <= nx) return std::lerp(y, ny, (progress - x) / (nx - x));
      x = nx;
      y = ny;
    }
    return 1;
  }

  static double jitter(const int (&keys)[23], double t) {
    t = std::clamp(t - 23, 0., 22.);
    const int i = std::min(21, int(t));
    return std::lerp(double(keys[i]), double(keys[i + 1]), t - i) / 1e6;
  }

 public:
  static void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate,
                     std::vector<Texture>& extra, Pixels a, Pixels b, Output out, double p) {
    constexpr int horizontal[]{0,    1997, -480,  -1978, -1965, -1959, -1295, -170,
                               389,  -137, -2049, -3724, -4440, -3357, -1751, -1015,
                               -695, -435, -1066, -2783, -3256, -1919, 0};
    constexpr int vertical[]{0,     -1304, -4995,  -6343, -4065, -3378, -5782, -7391,
                             -5478, -2717, -1443,  -1044, -705,  -1161, -1943, -3436,
                             -6486, -9569, -10948, -8872, -3958, -1067, 0};
    const double t = std::min(44.9999, p * 45);
    const auto light = archive.fetch(plate, int(t));
    const bool gate = t >= 4 && t < 31;
    const float ratio = float(image.width) / image.height;
    auto format = profile(ratio);
    auto& frame = extra[format.frame];
    const auto border = archive.fetch(frame, 0), label = archive.fetch(extra[5], 0);
    const double roll = 7 * sample((t - 4) / 27, {.52, .01, .48, .99});
    const float dx = jitter(horizontal, t) * .55;
    const auto fract = [](double x) { return float(x - std::floor(x)); };
    const float dy = fract(roll + jitter(vertical, t) * .25);
    const float scale = t < 18 ? 1 : 1.12 - .12 * sample((t - 18) / 27, {.26, .90, 1, .99});
    const float limit = gate ? .5f : .5f * scale;
    const auto src = t < 18 ? a : b;
    ae::parallelPass(image, out, [&](float x, float y, std::size_t offset) {
      const float u = x / image.width, v = y / image.height;
      const float sx = u - dx - .5f, sy = v - dy - .5f;
      Color c{};
      const auto video = [&](float row) {
        if (std::abs(sx) <= limit && std::abs(row) <= limit)
          c = image.sample(src, .5f + sx / scale, .5f + row / scale);
      };
      if (t < 31) video(sy);
      video(sy + 1);
      if (gate) {
        c = ae::normal(c, frame.size.sample(border, u, fract(v - roll)));
        const float tx = (u - .5f - format.x) * ratio / (.071038254f * format.scale) + .5f;
        const float ty = v - .5f - roll - format.y;
        for (float r : {ty, ty + 1})
          if (tx >= 0 && tx <= 1 && std::abs(r) <= .5f * format.scale)
            c = ae::normal(c, extra[5].size.sample(label, tx, r / format.scale + .5f));
      }
      c = ae::quantize(c);
      const auto screen = plate.size.sample(light, u, v);
      for (int i = 0; i < 3; ++i) c[i] += (c[3] - c[i]) * screen[i] / 255;
      return ae::normal(readColor(a, offset), c);
    });
  }
};

}  // namespace qcut::transitions
