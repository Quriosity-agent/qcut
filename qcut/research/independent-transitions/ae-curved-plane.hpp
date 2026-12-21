#pragma once

#include "ae-animated-value.hpp"
#include "ae-gaussian.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

struct CurvedPlane {
  AnimatedValue amount, blur;
  float radius = 0;

  void read(MediaArchive& archive, bool bulge) {
    amount.read(archive, -1, 1);
    if (bulge) {
      archive.record(radius);
      checkMedia(radius >= .01f && radius <= 8);
    } else {
      blur.read(archive, 0, 200);
    }
  }

  static void arch(const Sampler& image, Pixels source, Output out, float bend) {
    const float height = std::abs(bend);
    const float angle = std::atan2(height, 1 - height);
    const float radius = 1 / std::sin(angle);
    const float center = (1 - height) / height;
    std::vector<UV> columns(image.width);
    for (std::size_t i = 0; i < image.width; ++i) {
      const float x = (i + .5f) * 2 / image.width - 1;
      const float u = std::asin(x / radius) / angle;
      // Rationalize the sagitta so tiny bends do not subtract two large radii.
      const float y = (1 - x * x) / (std::sqrt(radius * radius - x * x) + center);
      columns[i] = {.5f + u * .5f, std::copysign(y * .5f, bend)};
    }
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const auto col = columns[std::size_t(x)];
      const UV uv{col.u, y / image.height + col.v};
      return uv.inside() ? texture(image, source, uv) : Color{};
    });
  }

  void bulge(const Sampler& image, Pixels source, Output out, float height) const {
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float u = x / image.width - .5f, v = y / image.height - .5f;
      const float r = std::sqrt(u * u + v * v) / radius;
      const float t = std::sqrt(std::max(0.f, 1 - r));
      // Fit the radial displacement of a coordinate ramp, with no displacement outside.
      const float falloff = t * (1 + r * (-.32914f + r * (-.04956f + r * .03678f)));
      const float scale = 1 - 2 * height * falloff;
      return texture(image, source, {.5f + u * scale, .5f + v * scale});
    });
  }

  void draw(const Sampler& image, Pixels source, Output out, double time,
            std::vector<std::uint8_t>& full, std::vector<std::uint8_t>& scratch) const {
    const float bend = amount.at(time);
    if (radius > 0) {
      if (bend == 0) std::copy(source.begin(), source.end(), out.begin());
      else bulge(image, source, out, bend);
      return;
    }
    const float intensity = blur.at(time);
    if (std::abs(bend) >= 1e-7f) {
      if (intensity <= .01f) return arch(image, source, out, bend);
      full.resize(out.size());
      arch(image, source, full, bend);
      source = full;
    }
    if (intensity <= .01f) {
      std::copy(source.begin(), source.end(), out.begin());
      return;
    }
    auto kernel = GaussianBlur::matte(image, intensity, .5f);
    const auto bytes = kernel.size.width * kernel.size.height * 4;
    scratch.resize(2 * bytes);
    kernel.filter(image, source, out, Output(scratch).first(bytes), Output(scratch).last(bytes),
                  intensity, 1, .5f, 0, true);
  }
};

}  // namespace qcut::transitions::ae
