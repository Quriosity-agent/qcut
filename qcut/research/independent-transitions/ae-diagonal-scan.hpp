#pragma once

#include "ae-blend.hpp"
#include "ae-keyframes.hpp"
#include "ae-layers.hpp"

namespace qcut::transitions {

class DiagonalScan {
  Sampler image_;
  AEInputs inputs_;
  std::vector<std::uint8_t> dots_, edge_;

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
    const float coverage = std::lerp(weight, 1.f, weight);
    for (int k = 0; k < 3; ++k)
      color[k] = std::lerp(c[k] / alpha, color[k], weight) * coverage * 255;
    color[3] = coverage * 255;
    return ae::quantize(ae::normal(c, color));
  }

  Color contour(float x, float y, float alpha) const {
    const float step = std::min(image_.width, image_.height) / 720.f;
    Color dx{}, dy{};
    for (int j = -1; j <= 1; ++j) {
      for (int i = -1; i <= 1; ++i) {
        if (!i && !j) continue;
        const auto c =
            image_.sample(edge_, (x + i * step) / image_.width, (y + j * step) / image_.height);
        for (int k = 0; k < 3; ++k) {
          dx[k] += c[k] * i * (j ? 1 : 2);
          dy[k] += c[k] * j * (i ? 1 : 2);
        }
      }
    }
    Color out{0, 0, 0, alpha};
    for (int k = 0; k < 3; ++k)
      out[k] = std::nearbyint(255 * smoothStep(0, 65025, dx[k] * dx[k] + dy[k] * dy[k]));
    return out;
  }

 public:
  DiagonalScan(int width, int height) : image_(width, height) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    const bool opaque = inputs_.prepare(a, b);
    const double time = std::round(progress * 1e6) / 1e6 * (59. / 30 - .00001);
    // Each successive band starts two design frames later.
    const auto fraction = [&](double start, double stop) {
      return ae::Easing{.6, 0, .4, 1}.sample(std::clamp((time - start) / (stop - start), 0., 1.));
    };
    const float start = 2 * fraction(0, 1.633333) - .5;
    const float border = 1.98 * fraction(.066667, 1.7) - .5;
    const float rainbow = 1.98 * fraction(.133333, 1.766667) - .5;
    const float finish = 1.98 * fraction(.2, 1.833333) - .5;
    const float phase = time / 1.966667;
    const float w = image_.width, h = image_.height;
    const auto position = [&](float x, float y) {
      return .5f + (x / w - .5f) * .984807753f + (y / h - .5f) * .173648178f;
    };
    const Sampler half(std::max<std::size_t>(1, image_.width / 2),
                       std::max<std::size_t>(1, image_.height / 2));
    dots_.resize(4 * half.width * half.height);
    edge_.resize(out.size());
    ae::parallelPass(half, dots_, [&](float x, float y, std::size_t) {
      return image_.sample(b, x / half.width, y / half.height);
    });
    ae::parallelPass(image_, edge_, [&](float x, float y, std::size_t i) {
      return position(x, y) <= border ? readColor(b, i) : Color{};
    });
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t i) {
      const float d = position(x, y);
      const Color front = readColor(b, i);
      const Color back = readColor(a, i);
      if (opaque) {
        if (d <= finish) return front;
        if (d <= rainbow) return spectrum(front, phase);
        if (d <= border) return contour(x, y, 255);
        if (d >= start) return back;
      }
      const auto c = half.sample(dots_, x / w, y / h);
      const float luma = (.299f * c[0] + .587f * c[1] + .114f * c[2]) / std::max(c[3], .255f);
      const float u = (x - .5f * w) / h, v = .5f - y / h;
      const auto frac = [](float f) { return f - std::floor(f) - .5f; };
      const float r =
          std::hypot(frac(51 * (.8660254f * u + .5f * v)), frac(.8660254f * v - .5f * u));
      const float ink = luma + r >= .9f ? c[3] : 0;
      Color pixel = ae::quantize({ink, ink, ink, c[3]});
      const auto over = [&](Color layer) { pixel = ae::quantize(ae::normal(pixel, layer)); };
      if (d >= start) over(back);
      if (d <= border) {
        over(back);
        over(contour(x, y, front[3]));
      }
      if (d <= rainbow) over(spectrum(front, phase));
      if (d <= finish) over(front);
      return pixel;
    });
  }
};

}  // namespace qcut::transitions
