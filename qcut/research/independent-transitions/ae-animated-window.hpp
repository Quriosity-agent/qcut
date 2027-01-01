#pragma once

#include <span>

#include "ae-animated-value.hpp"
#include "ae-window.hpp"
#include "ae-spatial-path.hpp"

namespace qcut::transitions::ae {

// Eased progress beyond [0, 1] moves a scalar track past its keys. The path solver clamps it.
// Handles outside that range are often harmless, so look at the progress where it turns.
inline bool overshoots(const Easing& curve) {
  // One third of the slope is a(1-t)^2 + 2b(1-t)t + ct^2.
  const double a = curve.y1, b = curve.y2 - a, c = 1 - curve.y2, d = b * b - a * c;
  if (d <= 0) return false;
  const double root = -b - std::copysign(std::sqrt(d), b);
  for (double t : {a / (a + root), root / (root + c)}) {
    if (!(t > 0 && t < 1)) continue;
    const double progress = cubic(0, curve.y1, curve.y2, 1, t);
    // Noise in exported handles stays below the solver's own epsilon.
    if (progress < -1e-6 || progress > 1 + 1e-6) return true;
  }
  return false;
}

inline std::optional<Track<2>> pairedWindowCenter(std::span<const Segment<1>> xs,
                                                   std::span<const Segment<1>> ys) {
  if (xs.empty() || xs.size() != ys.size()) return std::nullopt;
  std::vector<Segment<2>> points;
  points.reserve(xs.size());
  bool moving = false;
  for (std::size_t i = 0; i < xs.size(); ++i) {
    const auto& a = xs[i];
    const auto& b = ys[i];
    const auto& p = a.easing;
    const auto& q = b.easing;
    if (a.start != b.start || a.end != b.end || a.hold != b.hold ||
        p.x1 != q.x1 || p.y1 != q.y1 || p.x2 != q.x2 || p.y2 != q.y2)
      return std::nullopt;
    Segment<2> step{a.start, a.end, {a.from[0], b.from[0]}, {a.to[0], b.to[0]}, p, a.hold};
    if (!step.hold && step.from != step.to) {
      // An overshooting step gets no path but still counts. The card's edges need the pair.
      moving = true;
      // The path solver's distance epsilon is measured in design pixels.
      if (!overshoots(p)) step.path.emplace(step.from, step.from, step.to, step.to, 1080);
    }
    points.push_back(std::move(step));
  }
  if (!moving) return std::nullopt;
  return Track<2>(std::move(points));
}

// A child that moves along one axis follows a straight spatial path, not a scalar ease.
// Its handles sit a sixth of the way in from both keys.
inline std::optional<Track<2>> straightWindowCenter(const AnimatedValue& x,
                                                     const AnimatedValue& y,
                                                     double units = 1080) {
  const bool alongX = x.animated();
  if (alongX == y.animated()) return std::nullopt;
  const double fixed = (alongX ? y : x).value(0);
  const auto place = [&](double moving) {
    return alongX ? Point<2>{moving, fixed} : Point<2>{fixed, moving};
  };
  const auto keys = (alongX ? x : y).segments();
  std::vector<Segment<2>> points;
  points.reserve(keys.size());
  bool curved = false;
  for (const auto& key : keys) {
    const double from = key.from[0], to = key.to[0], handle = (to - from) / 6;
    Segment<2> step{key.start, key.end, place(from), place(to), key.easing, key.hold};
    // The path solver would clamp an overshooting step, so that one keeps its scalar ease.
    if (!key.hold && from != to && !overshoots(key.easing)) {
      step.path.emplace(step.from, place(from + handle), place(to - handle), step.to, units);
      curved = true;
    }
    points.push_back(std::move(step));
  }
  // Without a path the scalar channels already hold the exact position.
  if (!curved) return std::nullopt;
  return Track<2>(std::move(points));
}

struct AnimatedWindow {
  static constexpr double kPanelFov = 39.6;
  AnimatedValue cx, cy, width, height, degrees, radius, feather, opacity;
  AnimatedValue left, top, right, bottom;
  std::optional<Track<2>> path, center;
  std::optional<AnimatedValue> parentScale;
  std::optional<std::array<AnimatedValue, 2>> tilt;
  std::optional<Track<2>> parentPath;
  float parentX = .5f, parentY = .5f;
  bool bridgeAtStop = false, localPadding = false, halfOpen = false;
  bool softKey = false, videoPlate = false, inflatedPlate = false, anchoredStrip = false;
  bool printSurface = false;
  float anchorX = .5f, anchorY = .5f;
  bool inner = false, mirror = false, portraitCard = false;

  double designUnits() const { return anchoredStrip ? 1280 : 1080; }

  // An upright card on a path below a scaled parent. Callers still check for its mask.
  bool uprightScaledCard() const {
    return path && parentScale && !parentPath && !tilt && !mirror && !localPadding &&
           !halfOpen && anchorX == .5f && anchorY == .5f && !degrees.animated() &&
           degrees.value(0) == 0;
  }

  // Early flipping-card packs retained the temporal ease but reduced a 3D
  // position to X. Restore its spatial handles in the 1280-unit composition.
  void restoreFlipPath() {
    const auto keys = cx.segments();
    if (keys.size() != 1 || cy.animated() || cy.value(0) != .5) return;
    const auto& key = keys.front();
    if (key.hold || key.start != .125 || key.end != .791667 ||
        std::abs(key.from[0] - 2006. / 1280) > 1e-12 || key.to[0] != .5) return;
    auto point = [](double x) { return Point<2>{x / 1280 * 1080, 540}; };
    Segment<2> step{key.start, key.end, point(2006), point(640), key.easing};
    step.path.emplace(step.from, point(1896.59917449951), point(652.176072120667), step.to);
    path.emplace(std::vector<Segment<2>>{std::move(step)});
    cx = cy;  // Both scalar offsets stay centered under the spatial path.
  }

  void read(MediaArchive& archive) {
    int flags;
    archive.record(flags);
    checkMedia(flags >= 0 && flags <= 1023);
    if (flags & 4) {
      archive.record(anchorX, anchorY);
      checkMedia(std::abs(anchorX) <= 8 && std::abs(anchorY) <= 8);
    }
    // This legacy graph folded a moving parent anchor into the child offsets.
    anchoredStrip = archive.preset() == "ae-carousel-click" &&
                    archive.version() == "a1e04b9df980c4ab6e328845640f01b5";
    if (flags & 8) path = readSpatialPath(archive, designUnits());
    localPadding = (flags & 128) != 0;
    halfOpen = (flags & 512) != 0;
    inner = (flags & 1) != 0;
    mirror = (flags & 2) != 0;
    portraitCard = inner && archive.preset() == "ae-trending-stickers" &&
                   archive.version() == "64a3b2e735262ad491dabe9c7d2bba79";
    bridgeAtStop = (flags & 32) != 0;
    if (flags & 16) parentScale.emplace().read(archive, 0, 32);
    if (flags & 256) {
      archive.record(parentX, parentY);
      checkMedia(std::abs(parentX) <= 8 && std::abs(parentY) <= 8);
      parentPath = readSpatialPath(archive, 1080);
    }
    if (flags & 64) {
      for (auto& angle : tilt.emplace()) angle.read(archive, -36000, 36000, true);
    }
    cx.read(archive, -16, 16, true);
    cy.read(archive, -16, 16, true);
    if (flags == 65 && archive.preset() == "ae-flipping-flash" &&
        archive.version() == "3a51e0ef06036df5064fa34aecbb1f4f") restoreFlipPath();
    width.read(archive, 0, 32);
    height.read(archive, 0, 32);
    degrees.read(archive, -36000, 36000, true);
    radius.read(archive, 0, 256);
    const bool offsetFeather = inner && halfOpen;
    feather.read(archive, 0, 256, false, AnimatedValue::Spatial::None, offsetFeather);
    for (auto* channel : {&opacity, &left, &top, &right, &bottom}) channel->read(archive, 0, 1);
    if (inner && anchorX == .5f && anchorY == .5f && !path && !parentPath && !parentScale &&
        !mirror && !tilt && !localPadding && !halfOpen)
      center = pairedWindowCenter(cx.segments(), cy.segments());
    // The strip's inset and outer cards share spatial position tracks, including
    // frames where the animated mask is zero. Other inset masks keep scalar motion.
    const auto masks = [](const AnimatedValue& channel) {
      if (!channel.animated()) return channel.value(0) != 0;
      for (const auto& key : channel.segments()) {
        if (key.from[0] != 0 || key.to[0] != 0) return true;
      }
      return false;
    };
    if ((!inner || anchoredStrip) && uprightScaledCard() && (masks(radius) || masks(feather)))
      center = straightWindowCenter(cx, cy, designUnits());
  }

  std::optional<Point<2>> portraitPosition(double t) const {
    const auto xs = cx.segments(), ys = cy.segments();
    if (xs.size() != ys.size()) return std::nullopt;
    // Undo normalized coordinates at the authored precision. A one-ULP error
    // in a stationary key changes the distance solver's last interval.
    const auto point = [](double x, double y) {
      return Point<2>{std::round(x * 1080 * 1e9) / 1e9, std::round(y * 1440 * 1e9) / 1e9};
    };
    for (std::size_t i = 0; i < xs.size(); ++i) {
      const auto& x = xs[i];
      const auto& y = ys[i];
      if (t < x.start || t >= x.end || x.hold || y.hold || x.start != y.start || x.end != y.end) continue;
      const auto a = point(x.from[0], y.from[0]), b = point(x.to[0], y.to[0]);
      const MotionPath<2, true> motion(a, a, b, b);
      const auto p = motion.sample(x.easing.sample((t - x.start) / (x.end - x.start)));
      return Point<2>{p[0] / 1080, p[1] / 1440};
    }
    return std::nullopt;
  }

  Point<2> originAt(double t) const {
    if (portraitCard) {
      if (auto value = portraitPosition(t)) return *value;
    }
    if (center) return center->at(t).value();
    const Point<2> origin{cx.value(t), cy.value(t)};
    if (!halfOpen || inner || cx.animated() == cy.animated()) return origin;
    // The half-open cards use a 1280-unit square composition. Even a stationary
    // spatial segment goes through the exporter's distance solver, which can
    // extrapolate past its last knot and nudge a pixel-centred edge.
    for (const auto& key : (cx.animated() ? cx : cy).segments()) {
      if (t < key.start || t >= key.end || key.hold || key.from != key.to) continue;
      constexpr double units = 1280;
      Point<2> p{origin[0] * units, origin[1] * units};
      p[cy.animated() ? 1 : 0] = key.from[0] * units;
      const MotionPath<2, true> path(p, p, p, p);
      const auto point = path.sample(key.easing.sample((t - key.start) / (key.end - key.start)));
      return {point[0] / units, point[1] / units};
    }
    return origin;
  }

  template <typename Real>
  WindowPlacement<Real> placement(const Sampler& size, double t, Real angle, float alpha,
                                  bool backing) const {
    const auto origin = originAt(t);
    WindowPlacement<Real> pose{Real(origin[0]), Real(origin[1]), Real(width.value(t)),
                               Real(height.value(t)), angle, radius.at(t), feather.at(t),
                               alpha, inner, mirror};
    pose.localPadding = localPadding || portraitCard || inflatedPlate;
    pose.videoPlate = videoPlate && !backing;
    if (inflatedPlate || pose.videoPlate || (portraitCard && angle != 0)) pose.horizontalFov = kPanelFov;
    pose.halfOpen = halfOpen;
    pose.softKey = softKey && !backing;
    if (path) {
      const auto position = path->at(t).value();
      // Parent translation and the child path share one rasterization.
      const double units = designUnits();
      pose.cx += position[0] / units - .5;
      pose.cy += position[1] / units - .5;
      if (anchoredStrip && uprightScaledCard()) {
        // Parent anchor and child position enter separate float transforms.
        const float scale = float(parentScale->value(t) * 100) / 100;
        const auto axis = [&](int i, double ratio) {
          const float child = (origin[i] - .5) * units;
          const float anchor = .5 * units - position[i];
          const float a = (2 * child / units - 1) * ratio;
          const float b = (1 - 2 * anchor / units) * ratio;
          const float childOffset = a * scale;
          const float parentOffset = b * scale;
          return childOffset + parentOffset;
        };
        pose.horizontalFov = kPanelFov;
        pose.bottomUp = true;
        // The card at the strip origin uses the initial input surface. The remaining
        // cards are sampled from bottom-origin render targets.
        pose.bottomTexture = origin[0] != .5 || origin[1] != .5;
        pose.parentCamera = {axis(0, double(size.width) / size.height), axis(1, -1),
                             scale * (float(width.value(t) * 100) / 100),
                             scale * (float(height.value(t) * 100) / 100)};
      }
    }
    pose.expanded = pose.videoPlate || path.has_value() || anchorX != .5f || anchorY != .5f;
    const bool flatKey = pose.softKey && !mirror && angle == 0;
    if ((printSurface || flatKey) && !path && !parentScale && !parentPath && !tilt && !halfOpen &&
        !inner && anchorX == .5f && anchorY == .5f) {
      // Flat layers store float positions in a 1080-unit square before camera placement.
      const double aspect = double(size.width) / size.height;
      const float x = origin[0] * 1080, y = origin[1] * 1080;
      pose.parentCamera = {float((x / 540. - 1) * aspect), float(1 - y / 540.),
                           float(pose.width), float(pose.height)};
      pose.horizontalFov = kPanelFov;
      pose.expanded = printSurface;
      pose.printSurface = printSurface;
      pose.bottomTexture = flatKey;
    }
    if (backing) pose.radius = pose.feather = 0;
    // Inner-masked photo cards widen their diagonal in layer space before placement.
    if (center && angle != 0 && (pose.radius || pose.feather)) pose.localPadding = true;
    // Upright masked cards below a scaled parent do the same, whether or not they move.
    if (uprightScaledCard() && (pose.radius || pose.feather)) pose.localPadding = true;
    // A nested layer rotates and scales about its own pivot before the parent's transform.
    if (parentPath) {
      const auto position = parentPath->at(t).value();
      const float scale = parentScale ? parentScale->at(t) : 1;
      pose.cx = position[0] / 1080 + (pose.cx - parentX) * scale;
      pose.cy = position[1] / 1080 + (pose.cy - parentY) * scale;
      pose.width *= scale;
      pose.height *= scale;
    } else if (parentScale) {
      const float scale = parentScale->at(t);
      pose.cx = .5f + (pose.cx - .5f) * scale;
      pose.cy = .5f + (pose.cy - .5f) * scale;
      pose.width *= scale;
      pose.height *= scale;
    }
    if (tilt) {
      pose.pitch = (*tilt)[0].at(t);
      pose.yaw = (*tilt)[1].at(t);
    }
    if (pose.pitch != 0 || pose.yaw != 0) {
      pose.anchorX = anchorX;
      pose.anchorY = anchorY;
    } else if (anchorX != .5f || anchorY != .5f) {
      const Real turn = pose.rotation();
      const Real dx = (.5f - anchorX) * pose.width * size.width;
      const Real dy = (.5f - anchorY) * pose.height * size.height;
      pose.cx += (std::cos(turn) * dx - std::sin(turn) * dy) / size.width;
      pose.cy += (std::sin(turn) * dx + std::cos(turn) * dy) / size.height;
    }
    return pose;
  }

  void draw(const Sampler& size, Pixels front, Output out, double t,
            std::vector<std::uint8_t>& crop, std::vector<std::uint8_t>& scratch,
            bool backing = false) const {
    const float alpha = opacity.at(t);
    const auto l = left.at(t), r = right.at(t), u = top.at(t), b = bottom.at(t);
    if (r <= l || b <= u || alpha == 0) return;
    if (l > 0 || r < 1 || u > 0 || b < 1) {
      // Crop in source space before placement so the crop travels with the card.
      crop.resize(out.size());
      parallelPass(size, crop, [&](float x, float y, std::size_t offset) {
        if (x < l * size.width || x >= r * size.width ||
            y < u * size.height || y >= b * size.height) return Color{};
        return readColor(front, offset);
      });
      front = crop;
    }
    const double angle = degrees.value(t);
    // Keep subpixel path coordinates through the rotated card's edge test.
    if (!portraitCard && (path || center) && angle != 0 && !mirror && !tilt && !localPadding && !halfOpen &&
        !parentScale && !parentPath && alpha == 1) {
      renderWindow(size, front, out, placement(size, t, angle, alpha, backing), scratch);
    } else {
      renderWindow(size, front, out, placement(size, t, float(angle), alpha, backing), scratch);
    }
  }
};

}  // namespace qcut::transitions::ae
