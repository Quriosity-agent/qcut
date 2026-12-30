#pragma once

#include "ae-blend.hpp"
#include "ae-keyframes.hpp"
#include "ae-layers.hpp"
#include "ae-raster.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions {

class DiagonalScan {
  Sampler image_;
  ae::RasterGrid grid_;
  AEInputs inputs_;
  std::vector<std::uint8_t> dots_, edge_;

  // The GPU rounds the first product of a dot product and fuses the next one onto it.
  static float dot(ae::UV a, ae::UV b) { return std::fma(a.v, b.v, a.u * b.u); }

  static Color spectrum(Color c, float phase) {
    const float alpha = std::max(c[3], .001f);
    if (c[3] == 0) return {};
    const float mean = (c[0] + c[1] + c[2]) / (3 * alpha);
    const float value = mean < .001f || std::abs(mean - 1) < .001f ? 0 : mean + phase;
    const float hue = 6 * (value - std::floor(value));
    const int index = int(hue) % 6;
    const float t = (hue - std::floor(hue)) / 1.006f;
    constexpr Color wheel[] = {{1, 0, 0, 1}, {1, 1, 0, 1}, {0, 1, 0, 1}, {0, 1, 1, 1},
                               {0, 0, 1, 1}, {1, 0, 1, 1}, {1, 0, 0, 1}};
    auto color = mixColor(wheel[index], wheel[index + 1], t);
    const float weight = alpha / 255;
    const float coverage = rgba8::mix(weight, 1, weight);
    for (int k = 0; k < 3; ++k)
      color[k] = rgba8::mix(c[k] / alpha, color[k], weight) * coverage * 255;
    color[3] = coverage * 255;
    return ae::quantize(ae::normal(c, color));
  }

  Color contour(float x, float y, float alpha) const {
    const float step = std::min(image_.width, image_.height) / 720.f;
    Color dx{}, dy{};
    for (int j = -1; j <= 1; ++j) {
      for (int i = -1; i <= 1; ++i) {
        if (!i && !j) continue;
        const auto c = rgba8::sampleBytesXY(image_, edge_, x + i * step, y + j * step);
        for (int k = 0; k < 3; ++k) {
          dx[k] += c[k] * i * (j ? 1 : 2);
          dy[k] += c[k] * j * (i ? 1 : 2);
        }
      }
    }
    Color out{0, 0, 0, alpha};
    for (int k = 0; k < 3; ++k)
      out[k] = std::nearbyint(
          255 * smoothStep(0, 65025, std::fma(dx[k], dx[k], dy[k] * dy[k])));
    return out;
  }

 public:
  DiagonalScan(int width, int height) : image_(width, height), grid_(image_) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    const bool opaque = inputs_.prepare(a, b);
    const double time = std::round(progress * 1e6) / 1e6 * (59. / 30 - .00001);
    // Each successive band starts two design frames later.
    const auto fraction = [&](double start, double stop, ae::Easing curve = {.6, 0, .4, 1}) {
      return curve.sample(std::clamp((time - start) / (stop - start), 0., 1.));
    };
    // A wipe gets its completion as a float and removes what lies before 2p - 1.
    const auto wipe = [](double completion) { return 2 * float(completion) - 1; };
    const float start = wipe(fraction(0, 1.633333));
    const float border = wipe(.99 * fraction(.066667, 1.7));
    const float rainbow = wipe(.99 * fraction(.133333, 1.766667));
    const float finish = wipe(.99 * fraction(.2, 1.833333));
    // The palette turns once at constant speed, but still through the quantized time solver.
    const float phase = fraction(0, 1.966667, {1. / 6, 1. / 6, 5. / 6, 5. / 6});
    const float w = image_.width, h = image_.height;
    // Interpolated coordinate from the center, v pointing up. Its last bit decides at an edge.
    const auto centered = [&](float x, float y) {
      const auto [u, v] = grid_.seed(x, y, false);
      return ae::UV{u - .5f, v - .5f};
    };
    const auto position = [&](float x, float y) {
      return dot(centered(x, y), {.984807753f, -.173648178f});
    };
    const Sampler half(std::max<std::size_t>(1, image_.width / 2),
                       std::max<std::size_t>(1, image_.height / 2));
    dots_.resize(4 * half.width * half.height);
    edge_.resize(out.size());
    ae::parallelPass(half, dots_, [&](float x, float y, std::size_t) {
      return ae::samplePlate(image_, b, {x / half.width, y / half.height});
    });
    ae::parallelPass(image_, edge_, [&](float x, float y, std::size_t i) {
      return position(x, y) < border ? readColor(b, i) : Color{};
    });
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t i) {
      const float d = position(x, y);
      const Color front = readColor(b, i);
      const Color back = readColor(a, i);
      if (opaque) {
        if (d < finish) return front;
        if (d < rainbow) return spectrum(front, phase);
        if (d < border) return contour(x, y, 255);
        if (d >= start) return back;
      }
      const auto c = rgba8::sampleXY(half, dots_, x / w * half.width, y / h * half.height);
      const float luma = std::fma(c[2], .114f, dot({c[0], c[1]}, {.299f, .587f})) /
                         std::max(c[3], .001f);
      const auto [u, v] = centered(x, y);
      const ae::UV p{u * (w / h), v};
      const auto frac = [](float f) { return f - std::floor(f) - .5f; };
      const float r = std::hypot(frac(51 * dot(p, {.8660254f, .5f})),
                                 frac(dot(p, {-.5f, .8660254f})));
      // This layer is stored as RGBA8 as well, so its alpha rounds like the half-size picture.
      const float alpha = ae::samplePlate(half, dots_, {x / w, y / h})[3];
      const float ink = luma + r >= .9f ? alpha : 0;
      Color pixel{ink, ink, ink, alpha};
      const auto over = [&](Color layer) { pixel = ae::quantize(ae::normal(pixel, layer)); };
      if (d >= start) over(back);
      if (d < border) {
        over(back);
        over(contour(x, y, front[3]));
      }
      if (d < rainbow) over(spectrum(front, phase));
      if (d < finish) over(front);
      return pixel;
    });
  }
};

}  // namespace qcut::transitions
