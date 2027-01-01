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
      // Interpolate the projected chords of the 101-column plane.
      constexpr float segments = 101;
      const float column = (.5f + .5f * std::asin(x / radius) / angle) * segments;
      const float left = std::clamp(std::floor(column), 0.f, segments - 1);
      const auto project = [&](float j) {
        return std::sin((2 * j / segments - 1) * angle) * radius;
      };
      const auto sagitta = [&](float u) {
        // At full bend the two endpoints have both zero rise and zero divisor.
        const float rise = std::max(0.f, 1 - u * u);
        return rise > 0 ? rise / (std::sqrt(radius * radius - u * u) + center) : 0.f;
      };
      const float a = project(left), b = project(left + 1);
      const float t = (x - a) / (b - a);
      const float y = std::lerp(sagitta(a), sagitta(b), t);
      columns[i] = {(left + t) / segments, std::copysign(y * .5f, bend)};
    }
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const auto col = columns[std::size_t(x)];
      const UV uv{col.u, y / image.height + col.v};
      if (!uv.inside()) return Color{};
      const auto inset = [](float t) { return .5f + (t - .5f) * .9998f; };
      return samplePlate(image, source, {inset(uv.u), inset(uv.v)});
    });
  }

  void bulge(const Sampler& image, Pixels source, Output out, float height) const {
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float u = x / image.width - .5f, v = y / image.height - .5f;
      const float distance = std::sqrt(u * u + v * v);
      const float depth = std::max(0.f, 1 - distance / radius);
      // The unpinned lens retains a small displacement beyond the radius.
      const float falloff = std::sqrt(.001f + depth * smoothStep(-.001f, .001f, depth));
      const float scale = 1 - height * (2 - distance) * falloff;
      return samplePlate(image, source, {.5f + u * scale, .5f + v * scale});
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
    auto kernel = GaussianBlur::matte(image, intensity, .5f, GaussianBlur::MatteEdges::Discard);
    const auto bytes = kernel.size.width * kernel.size.height * 4;
    scratch.resize(2 * bytes);
    kernel.filter(image, source, out, Output(scratch).first(bytes), Output(scratch).last(bytes),
                  intensity, 1, .5f, 0, true);
  }
};

}  // namespace qcut::transitions::ae
