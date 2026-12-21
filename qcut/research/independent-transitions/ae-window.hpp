#pragma once

#include <vector>

#include "ae-blend.hpp"
#include "ae-card-projection.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

// Position and extent are fractions of the output. Mask units span 512 on the short edge.
struct WindowPose {
  float cx = .5f, cy = .5f, width = 1, height = 1, degrees = 0;
  float radius = 0, feather = 0, opacity = 1;
  bool inner = false, mirror = false, expanded = false;
  float pitch = 0, yaw = 0, anchorX = .5f, anchorY = .5f;
  bool localPadding = false, halfOpen = false;
};

inline void renderWindow(const Sampler& size, Pixels src, Output dst, const WindowPose& pose,
                         std::vector<std::uint8_t>& scratch) {
  const float w = size.width, h = size.height;
  const float cx = w * pose.cx, cy = h * pose.cy;
  if (pose.width <= 0 || pose.height <= 0 || pose.opacity <= 0) return;
  const float sx = 1 / (w * pose.width), sy = 1 / (h * pose.height);
  const float c = std::cos(pose.degrees * radians), s = std::sin(pose.degrees * radians);
  // Native rotated quads widen each diagonal vertex by 1e-5 world units.
  // Ten UV spans share that offset, and two world units span the viewport height.
  const float padding = h * 1e-5f / 20;
  const float width = w * pose.width, height = h * pose.height;
  const float xx = c * width + padding, yy = c * height + padding;
  const float xy = -s * height, yx = s * width;
  const float det = xx * yy - xy * yx;
  const bool projected = pose.pitch != 0 || pose.yaw != 0;
  if (!projected && !pose.mirror && pose.degrees == 0 &&
      (std::abs(pose.cx - .5f) > .5f * (1 + pose.width) ||
       std::abs(pose.cy - .5f) > .5f * (1 + pose.height)))
    return;
  if (pose.radius || pose.feather) {
    // The corner mask is rasterized before the layer transform.
    const float unit = std::min(w, h) / 512;
    const float radius = pose.radius * unit;
    const float softness = pose.feather * unit + .1f;
    scratch.resize(src.size());
    parallelPass(size, scratch, [&](float x, float y, std::size_t index) {
      auto color = readColor(src, index);
      const float dx = radius - std::min(x, w - x), dy = radius - std::min(y, h - y);
      if ((dx <= 0 || dy <= 0) && !pose.inner) return color;
      const float inside =
          radius - (dx <= 0 || dy <= 0 ? std::max(dx, dy) : std::sqrt(dx * dx + dy * dy));
      const float weight =
          pose.inner ? smoothStep(0, softness, inside) : smoothStep(-softness, 0, inside);
      for (float& v : color) v *= weight;
      return color;
    });
    src = scratch;
  }
  // A 50 mm camera on a 36 mm gate.
  const CardProjection plane(c, s, pose.yaw * radians, pose.pitch * radians, w / .72f);
  parallelPass(size, dst, [&](float x, float y, std::size_t index) {
    const float dx = x - cx, dy = y - cy;
    UV uv{.5f + (c * dx + s * dy) * sx, .5f + (c * dy - s * dx) * sy};
    if (projected) {
      // Intersect the viewing ray with the tilted card, including its reverse side.
      float px, py;
      if (!plane.intersect(x - .5f * w, y - .5f * h, dx, dy, px, py)) return readColor(dst, index);
      uv = {pose.anchorX + px * sx, pose.anchorY + py * sy};
    } else if (pose.localPadding) {
      // These quads expand before the model transform, relative to their own diagonal.
      constexpr float pad = (10.000009f - 10.f) / 20.f;
      const float anchor = uv.u <= uv.v ? -4.5f : 5.5f;
      uv.u -= pad * (uv.u - anchor);
      uv.v -= pad * (uv.v + anchor - 1);
    } else if ((pose.degrees != 0 || pose.expanded) && det != 0) {
      // Invert the expanded plane around the fixed vertex opposite the diagonal.
      const float anchor = uv.u <= uv.v ? -4.5f : 5.5f;
      const float du = uv.u - anchor, dv = uv.v + anchor - 1;
      uv.u -= (padding / det) * (yy * du - xy * dv);
      uv.v -= (padding / det) * (xx * dv - yx * du);
    }
    const auto back = readColor(dst, index);
    if (pose.mirror) uv = {mirror(uv.u), mirror(uv.v)};
    if (!uv.inside() || (pose.halfOpen && (uv.u >= 1 || uv.v >= 1))) return back;
    auto front = texture(size, src, uv);
    // Approximate the texture unit's central rounding bias before the blend.
    for (float& value : front) value = std::floor(value + (value < 128 ? 17.f : 15.f) / 32);
    return normal(back, front, pose.opacity);
  });
}

}  // namespace qcut::transitions::ae
