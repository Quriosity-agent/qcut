#pragma once

#include <numbers>
#include <optional>
#include <vector>

#include "ae-blend.hpp"
#include "ae-card-projection.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "ae-window-projection.hpp"

namespace qcut::transitions::ae {

// Position and extent are fractions of the output. Mask units span 512 on the short edge.
template <typename Real>
struct WindowPlacement {
  Real cx = .5f, cy = .5f, width = 1, height = 1, degrees = 0;
  float radius = 0, feather = 0, opacity = 1;
  bool inner = false, mirror = false, expanded = false;
  float pitch = 0, yaw = 0, anchorX = .5f, anchorY = .5f;
  bool localPadding = false, halfOpen = false;
  double horizontalFov = 0;
  bool softKey = false, videoPlate = false, printSurface = false;
  bool bottomUp = false, bottomTexture = false;
  struct ParentCamera { float x, y, width, height; };
  std::optional<ParentCamera> parentCamera = std::nullopt;

  Real rotation() const { return degrees * (std::numbers::pi_v<Real> / 180); }
};

using WindowPose = WindowPlacement<float>;

class WindowMask {
  float w, h, radius, softness;
  bool inner;

 public:
  WindowMask(const Sampler& size, float corner, float feather = 0, bool inset = false)
      : w(size.width), h(size.height), inner(inset) {
    const float unit = std::min(w, h) / 512;
    radius = corner * unit;
    softness = feather * unit + .1f;
  }

  Color apply(float x, float y, Color color) const {
    const float dx = radius - std::min(x, w - x), dy = radius - std::min(y, h - y);
    if ((dx <= 0 || dy <= 0) && !inner) return color;
    const float inside =
        radius - (dx <= 0 || dy <= 0 ? std::max(dx, dy) : std::sqrt(dx * dx + dy * dy));
    const float weight =
        inner ? smoothStep(0, softness, inside) : smoothStep(-softness, 0, inside);
    for (float& v : color) v *= weight;
    return color;
  }
};

template <typename Real = float>
inline void renderWindow(const Sampler& size, Pixels src, Output dst,
                         const WindowPlacement<Real>& pose, std::vector<std::uint8_t>& scratch) {
  const float w = size.width, h = size.height;
  const Real cx = w * pose.cx, cy = h * pose.cy;
  if (pose.width <= 0 || pose.height <= 0 || pose.opacity <= 0) return;
  const Real width = w * pose.width, height = h * pose.height;
  const Real sx = 1 / width, sy = 1 / height;
  const Real angle = pose.rotation();
  const Real c = std::cos(angle), s = std::sin(angle);
  // Native rotated quads widen each diagonal vertex by 1e-5 world units.
  // Ten UV spans share that offset, and two world units span the viewport height.
  const Real padding = h * Real(1e-5) / 20;
  const Real xx = c * width + padding, yy = c * height + padding;
  const Real xy = -s * height, yx = s * width;
  const Real det = xx * yy - xy * yx;
  const bool projected = pose.pitch != 0 || pose.yaw != 0;
  if (!projected && !pose.mirror && pose.degrees == 0 &&
      (std::abs(pose.cx - .5f) > .5f * (1 + pose.width) ||
       std::abs(pose.cy - .5f) > .5f * (1 + pose.height)))
    return;
  if (pose.radius || pose.feather) {
    // The corner mask is rasterized before the layer transform.
    const WindowMask mask(size, pose.radius, pose.feather, pose.inner);
    scratch.resize(src.size());
    parallelPass(size, scratch, [&](float x, float y, std::size_t index) {
      return mask.apply(x, y, readColor(src, index));
    });
    src = scratch;
  }
#ifdef QCUT_METAL_AE_WINDOW
  const bool tilted = projected && pose.halfOpen && !pose.mirror &&
                      pose.anchorX == .5f && pose.anchorY == .5f;
  if (tilted || (pose.horizontalFov > 0 && !projected && (!pose.mirror || pose.parentCamera))) {
    const float aspect = w / h;
    // Tilted cards use a 50 mm lens on a 36 mm gate.
    const double halfGate = tilted ? .36 : std::tan(pose.horizontalFov * std::numbers::pi / 360);
    const double distance = (double(size.width) / size.height) / halfGate;
    ScreenPanel panel;
    panel.view = {float(c * width / h), float(-s * width / h), 0, 0,
                  float(s * height / h), float(c * height / h), 0, 0,
                  0, 0, 1, 0, float((2 * cx - w) / h), float(1 - 2 * cy / h), -float(distance), 1};
    float focal = distance;
    if (tilted) {
      const auto axes = panel::Rotation3D::euler(pose.pitch, -pose.yaw, -pose.degrees);
      const float x = pose.width, y = pose.height;
      panel.view[0] = axes.x.x * x * aspect;
      panel.view[1] = axes.x.y * x * aspect;
      panel.view[2] = axes.x.z * x * aspect;
      panel.view[4] = axes.y.x * y;
      panel.view[5] = axes.y.y * y;
      panel.view[6] = axes.y.z * y;
      const float fovy = std::atan(1 / distance) * 360 / std::numbers::pi;
      focal = 1 / std::tan(fovy / 360 * std::numbers::pi_v<float>);
    } else if (pose.parentCamera || pose.videoPlate) {
      // The engine stores the vertical field of view in degrees before projection.
      const float fovy = std::atan(1 / distance) * 360 / std::numbers::pi;
      const float angle = fovy * std::numbers::pi / 360;
      focal = std::cos(angle) / std::sin(angle);
    }
    if (pose.parentCamera) {
      const auto& camera = *pose.parentCamera;
      // Retain the half-angle quaternion rounding before applying the clip aspect.
      const float half = pose.degrees * std::numbers::pi / 360;
      const float z = std::sin(half), cosine = 1 - 2 * z * z, sine = 2 * z * std::cos(half);
      panel.view[0] = camera.width * cosine * aspect;
      panel.view[1] = -camera.width * sine * aspect;
      panel.view[4] = camera.height * sine;
      panel.view[5] = camera.height * cosine;
      panel.view[12] = camera.x;
      panel.view[13] = camera.y;
    }
    panel.projection = inversePanelProjection(focal, aspect);
    const bool keyed = pose.softKey && pose.bottomTexture;
    panel.localPadding = tilted || pose.localPadding || keyed;
    panel.mirror = pose.mirror;
    panel.bottomTexture = pose.bottomTexture;
    PanelRenderer renderer;
    if (tilted || pose.videoPlate || keyed) {
      // Project and blend before RGBA8 quantization can erase fractional coverage.
      panel.opacity = pose.opacity;
      if (renderer.renderOver(size, src, dst, panel)) return;
    } else {
      panel.overlay = panel.full = 1;
      std::vector<std::uint8_t> card(src.size());
      const bool bottomUp = pose.printSurface || pose.bottomUp;
      if (renderer.renderScreens(size, src, src, card, {&panel, 1}, bottomUp)) {
        parallelPass(size, dst, [&](float, float, std::size_t index) {
          return normal(readColor(dst, index), readColor(card, index), pose.opacity);
        });
        return;
      }
    }
  }
#endif
  // Rounding w * size to float can put an edge on pixel centers just outside the card.
  // Products in double keep every bit, so those centers stay outside these half-open cards.
  const bool exactExtent = pose.halfOpen && !pose.inner && pose.radius > 0 && pose.feather == 0 &&
                           pose.degrees == 0 && !projected && !pose.mirror && !pose.expanded &&
                           !pose.localPadding;
  const double midX = double(w) * pose.cx, midY = double(h) * pose.cy;
  const double halfX = double(w) * pose.width / 2, halfY = double(h) * pose.height / 2;
  // A 50 mm camera on a 36 mm gate.
  const CardProjection plane(c, s, pose.yaw * radians, pose.pitch * radians, w / .72f);
  parallelPass(size, dst, [&](float x, float y, std::size_t index) {
    const Real dx = x - cx, dy = y - cy;
    Real u = .5f + (c * dx + s * dy) * sx, v = .5f + (c * dy - s * dx) * sy;
    if (projected) {
      // Intersect the viewing ray with the tilted card, including its reverse side.
      float px, py;
      if (!plane.intersect(x - .5f * w, y - .5f * h, dx, dy, px, py)) return readColor(dst, index);
      u = pose.anchorX + px * sx;
      v = pose.anchorY + py * sy;
    }
    // Half-open cards expand their diagonal in local space, including the
    // reverse side of a tilted card.
    if (pose.halfOpen || (!projected && pose.localPadding)) {
      undoLocalPadding(u, v);
      // A half-open axis-aligned extent owns a pixel centre lying exactly
      // on its left or top edge. A rounded float product is not sufficient.
      if (pose.halfOpen && !projected && pose.degrees == 0) {
        if (x == midX - halfX) u = 0;
        if (y == midY - halfY) v = 0;
      }
    } else if (!projected && (pose.degrees != 0 || pose.expanded) && det != 0) {
      // Invert the expanded plane around the fixed vertex opposite the diagonal.
      const Real anchor = u <= v ? -4.5 : 5.5;
      const Real du = u - anchor, dv = v + anchor - 1;
      u -= (padding / det) * (yy * du - xy * dv);
      v -= (padding / det) * (xx * dv - yx * du);
    }
    const auto back = readColor(dst, index);
    if (pose.mirror) {
      u = mirror(u);
      v = mirror(v);
    }
    // Decide edge ownership before converting subpixel coordinates to sampler floats.
    if (!(u >= 0 && v >= 0 && u <= 1 && v <= 1) ||
        (pose.halfOpen && (u >= 1 || v >= 1)) ||
        (exactExtent && (std::abs(x - midX) > halfX || std::abs(y - midY) > halfY))) return back;
    const UV uv{float(u), float(v)};
    auto front = texture(size, src, uv);
    // Soft mattes keep fractional alpha through the source-over operation.
    // Rounding coverage to a whole byte here would discard a dim emissive edge.
    if (pose.softKey || pose.videoPlate) return normal(back, rgba8::texel(front), pose.opacity);
    // Approximate the texture unit's central rounding bias before the blend.
    for (float& value : front) value = std::floor(value + (value < 128 ? 17.f : 15.f) / 32);
    return normal(back, front, pose.opacity);
  });
}

}  // namespace qcut::transitions::ae
