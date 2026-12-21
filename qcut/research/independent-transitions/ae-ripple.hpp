#pragma once

#include "ae-blend.hpp"
#include "ae-keyframes.hpp"
#include "ae-triangle.hpp"
#include "ae-turbulence.hpp"

namespace qcut::transitions {

class RippleDissolve {
  Sampler image_;
  AEInputs inputs_;
  std::vector<std::uint8_t> field_, mesh_, distorted_;
  static constexpr ae::Easing ease{.33, 0, .67, 1};

  // Twist is a vertex transform. Inverting a continuous swirl changes both
  // the triangle seams and the high-frequency detail of the following warp.
  void twist(Pixels source, float strength) {
    using namespace ae;
    constexpr int columns = 101, rows = 51;
    std::array<MeshVertex, columns + 1> previous{}, current{};
    std::fill(mesh_.begin(), mesh_.end(), 0);
    const auto sample = [&](float u, float v) {
      auto pixel = texture(image_, source, {u, v});
      for (auto& value : pixel) value = std::floor(value + (value < 128 ? 17.f : 15.f) / 32);
      return pixel;
    };
    for (int j = 0; j <= rows; ++j) {
      const float v = float(j) / rows;
      for (int i = 0; i <= columns; ++i) {
        const float u = float(i) / columns;
        const float amount = strength * std::sin(u * 3.1415925f) * std::sin(v * 3.1415925f);
        const float angle = amount * -.785398125f;
        const float c = std::cos(angle) * (1 - .25f * amount);
        const float s = std::sin(angle) * (1 - .25f * amount);
        const float x = .5f + (u - .5f) * c - (v - .5f) * s;
        const float y = .5f + (u - .5f) * s + (v - .5f) * c;
        current[i] = {x * image_.width, (1 - y) * image_.height,
                      .000106f + .99979f * u, .999898f - .99979f * v};
        if (!i || !j) continue;
        rasterTriangle(image_, mesh_, current[i - 1], previous[i - 1], current[i], sample);
        rasterTriangle(image_, mesh_, current[i], previous[i - 1], previous[i], sample);
      }
      previous = current;
    }
  }

  void layer(Pixels source, Output out, float strength, float zoom, float opacity, bool top) {
    using namespace ae;
    twist(source, strength);
    const float pitch = 1 + 4 * strength;
    Turbulence{strength * .5f, strength * 4, pitch, .25f, false, pitch}
        .draw(image_, mesh_, distorted_, field_);
    parallelPass(image_, out, [&](float x, float y, std::size_t i) {
      const UV uv{.5f + (x / image_.width - .5f) / zoom, .5f + (y / image_.height - .5f) / zoom};
      const auto pixel = quantize(texture(image_, distorted_, uv));
      return normal(top ? readColor(out, i) : Color{}, pixel, opacity);
    });
  }

 public:
  RippleDissolve(int width, int height) : image_(width, height) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    using namespace ae;
    if (copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    mesh_.resize(out.size());
    distorted_.resize(out.size());
    const double time = std::round(progress * 1e6) / 1e6 * 1.99999;
    constexpr std::array<float, 6> expansion{0, 30, 70, 120, 60, 0};
    constexpr std::array<float, 6> alpha{0, .1f, .3f, .7f, .9f, 1};
    const int i = std::min(4, int(time / .3));
    const float local = time >= 1.5 ? 1 : ease.sample(time / .3 - i);
    const float opacity = std::lerp(alpha[i], alpha[i + 1], local);
    const float bend = time >= 1.5 ? 1 : ease.sample(time / 1.5);
    const float zoomA = 1 + std::lerp(expansion[i], expansion[i + 1], local) / 540;
    const float zoomB = 1 + std::lerp(expansion[5 - i], expansion[4 - i], local) / 540;
    if (opacity < 1) layer(a, out, bend, zoomA, 1 - opacity, false);
    layer(b, out, 1 - bend, zoomB, opacity, opacity < 1);
  }
};

}  // namespace qcut::transitions
