#pragma once

#include "ae-keyframes.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "sequence-light-blur.hpp"

namespace qcut::transitions::legacy {

struct Pose {
  float cx, cy, xx, xy, yx, yy;
};

bool metalExpose(const Sampler&, Pixels, Output, std::span<const Pose>, float pivotX, float pivotY,
                 bool repeat);
bool metalBlur(const Sampler&, Pixels, Output, int radius, float step, float angle);
bool metalStraightZoom(const Sampler&, Pixels, Output, float x, float y, float power,
                       float quality);

inline Pose pose(const Sampler& frame, float x, float y, float scale, float angle) {
  const float cosine = std::cos(angle * ae::radians) / scale;
  const float sine = std::sin(angle * ae::radians) / scale;
  return {x,     y, cosine, sine * frame.height / frame.width, -sine * frame.width / frame.height,
          cosine};
}

inline void expose(const Sampler& frame, Pixels src, Output dst, std::span<const Pose> path,
                   float pivotX = .5f, float pivotY = .5f, bool repeat = true) {
#ifdef QCUT_METAL_BOKEH
  if (metalExpose(frame, src, dst, path, pivotX, pivotY, repeat)) return;
#endif
  ae::parallelPass(frame, dst, [&](float x, float y, std::size_t) {
    const float u = x / frame.width, v = y / frame.height;
    Color sum{};
    for (const auto& p : path) {
      const float dx = u - p.cx, dy = v - p.cy;
      const float s = pivotX + p.xx * dx + p.xy * dy;
      const float t = pivotY + p.yx * dx + p.yy * dy;
      const auto tap =
          ae::texture(frame, src, repeat ? ae::UV{ae::mirror(s), ae::mirror(t)} : ae::UV{s, t});
      for (int k = 0; k < 4; ++k) sum[k] += tap[k];
    }
    for (float& c : sum) c /= path.size();
    return sum;
  });
}

inline void straightZoom(const Sampler& im, Pixels src, Output dst, float x, float y, float power,
                         float quality) {
#ifdef QCUT_METAL_BOKEH
  if (metalStraightZoom(im, src, dst, x, y, power, quality)) return;
#endif
  const float zoom = power * im.width / 225.f;
  const float count = std::abs(zoom) * std::clamp(quality / 100, .1f, 1.f) * 1.8f;
  ae::parallelPass(im, dst, [&](float col, float row, std::size_t at) {
    const float u = col / im.width, v = row / im.height, dx = u - x, dy = v - y;
    const float samples = 1 + count * std::sqrt(dx * dx + dy * dy);
    const float step = zoom / (im.width * std::floor(samples));
    Color sum = readColor(src, at);
    int n = 1;
    for (int j = 1; j < samples; ++j) {
      const float du = step * j * dx, dv = step * j * dy;
      const auto b = ae::texture(im, src, {u - du, v - dv});
      for (int k = 0; k < 4; ++k) sum[k] += b[k];
      ++n;
    }
    for (float& c : sum) c /= n;
    return sum;
  });
}

inline void blur(const Sampler& im, Pixels src, Output dst, int radius, float step, float angle) {
  if (radius <= 0 || step == 0) {
    std::copy(src.begin(), src.end(), dst.begin());
    return;
  }
#ifdef QCUT_METAL_BOKEH
  if (radius >= 3 && metalBlur(im, src, dst, radius, step, angle)) return;
#endif
  const float pitch = step * std::min(im.width, im.height) / 720.f;
  const float dx = std::cos(angle * ae::radians) * pitch / im.width;
  const float dy = -std::sin(angle * ae::radians) * pitch / im.height;
  std::vector<float> weights(radius + 1);
  float total = 1;
  for (int j = 1; j <= radius; ++j) {
    const float r = 3.75f * j / radius;
    weights[j] = std::exp(-.5f * r * r);
    total += 2 * weights[j];
  }
  ae::parallelPass(im, dst, [&](float x, float y, std::size_t at) {
    const float u = x / im.width, v = y / im.height;
    Color sum = readColor(src, at);
    for (float& c : sum) c = sequenceLinearLight(c);
    for (int j = 1; j <= radius; ++j) {
      const auto a = ae::texture(im, src, {u + j * dx, v + j * dy});
      const auto b = ae::texture(im, src, {u - j * dx, v - j * dy});
      for (int k = 0; k < 4; ++k)
        sum[k] += weights[j] * (sequenceLinearLight(a[k]) + sequenceLinearLight(b[k]));
    }
    for (float& c : sum) c = 255 * std::pow(c / total, 1 / 2.2f);
    return sum;
  });
}

}  // namespace qcut::transitions::legacy
