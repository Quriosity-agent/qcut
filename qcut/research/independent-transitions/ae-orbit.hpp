#pragma once

#include "ae-animated-value.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include <numbers>

namespace qcut::transitions::ae {

class Orbit {
  struct Vector {
    float x, y, z;
    Vector operator*(float k) const { return {x*k, y*k, z*k}; }
    Vector operator+(Vector v) const { return {x+v.x, y+v.y, z+v.z}; }
  };

  struct Rotation3D {
    Vector x, y, z;
    Vector apply(Vector v) const { return x*v.x + y*v.y + z*v.z; }
    Rotation3D append(const Rotation3D& r) const { return {apply(r.x), apply(r.y), apply(r.z)}; }

    // AE spin is an additional rotation about the panel's oriented normal.
    struct Quaternion {
      float x, y, z, w;

      static Quaternion axis(Vector axis, double degrees) {
        const float angle = float(degrees * (std::numbers::pi / 180)) * .5f;
        const float scale = std::sin(angle);
        return {axis.x * scale, axis.y * scale, axis.z * scale, std::cos(angle)};
      }
      Quaternion operator*(Quaternion q) const {
        return {w*q.x + x*q.w + y*q.z - z*q.y, w*q.y - x*q.z + y*q.w + z*q.x,
                w*q.z + x*q.y - y*q.x + z*q.w, w*q.w - x*q.x - y*q.y - z*q.z};
      }
      Rotation3D rotation() const {
        return {{1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)},
                {2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x)},
                {2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)}};
      }
    };

    static Rotation3D euler(float pitch, float yaw, float roll, float spin = 0) {
      const auto basis = Quaternion::axis({1, 0, 0}, pitch) * Quaternion::axis({0, 1, 0}, yaw)
                       * Quaternion::axis({0, 0, 1}, roll);
      return (Quaternion::axis(basis.rotation().z, spin) * basis).rotation();
    }
  };

  struct Panel {
    bool second, full;
    Vector center;
    float width, height, x, y, pivotX, pivotY, zoom, angle;
    AnimatedValue scale, pitch, yaw, roll, spin, opacity, hide;

    void read(MediaArchive& archive) {
      archive.record(second, full, center.x, center.y, center.z, width, height,
                     x, y, pivotX, pivotY, zoom, angle);
      for (float value : {center.x, center.y, center.z}) checkMedia(std::abs(value) <= 16384);
      for (float value : {x, y, pivotX, pivotY}) checkMedia(std::abs(value) <= 16);
      checkMedia(width >= 1 && width <= 8192 && height >= 1 && height <= 8192 &&
                 zoom >= .01f && zoom <= 100 && std::abs(angle) <= 36000);
      scale.read(archive, .01, 32, false, AnimatedValue::Spatial::UniformScale);
      for (auto* a : {&pitch, &yaw, &roll, &spin}) a->read(archive, -36000, 36000, true);
      opacity.read(archive, 0, 1);
      hide.read(archive, 0, 1);
    }
  };

  static constexpr float halfCanvas = 540;
  static constexpr float padding = halfCanvas * 1e-5f;

  struct Plane {
    const Panel& p;
    const Sampler& image;
    Pixels src;
    Vector center, right, down;
    float opacity, hidden, cosine, sine, aspect;

    // The crop is rendered to RGBA8 before projection. Reconstruct only
    // the four texels needed for this sample instead of allocating 21 plates.
    Color card(UV uv) const {
      const auto pixel = [](float u, float size) {
        return std::clamp(std::nearbyint(u * size * 256) / 256 - .5f, 0.f, size - 1.f);
      };
      const float x = pixel(uv.u, image.width), y = pixel(uv.v, image.height);
      const float x0 = std::floor(x), y0 = std::floor(y);
      const auto texel = [&](float col, float row) {
        const float du = (col + .5f) / image.width - p.x, dv = 1 - (row + .5f) / image.height - p.y;
        UV at{mirror(p.pivotX + (cosine * du - sine * dv / aspect) / p.zoom),
              1 - mirror(p.pivotY + (cosine * dv + sine * du * aspect) / p.zoom)};
        return quantize(texture(image, src, at));
      };
      const auto scan = [&](float row) {
        return mixColor(texel(x0, row), texel(x0 + 1, row), x - x0);
      };
      return mixColor(scan(y0), scan(y0 + 1), y - y0);
    }

    Color project(float x, float y, Color base) const {
      const float ax = right.x - x * right.z, ay = right.y - y * right.z;
      const float bx = down.x - x * down.z, by = down.y - y * down.z;
      const float det = ax * by - ay * bx;
      if (std::abs(det) < 1e-6f) return base;
      // The two tenfold triangles have opposite offsets along the diagonal.
      float dx = x * center.z - center.x - padding * .5f;
      float dy = y * center.z - center.y + padding * .5f;
      float u = (dx * by - dy * bx) / det;
      float v = (dy * ax - dx * ay) / det;
      if (u > v) {
        dx += padding;
        dy -= padding;
        u = (dx * by - dy * bx) / det;
        v = (dy * ax - dx * ay) / det;
        if (u < v) return base;
      }
      if (std::abs(u) > .5f || std::abs(v) > .5f || center.z + u * right.z + v * down.z <= 0)
        return base;
      UV uv{.5f + u, .5f + v};
      const auto color = p.full ? texture(image, src, uv) : card(uv);
      if (p.full) {
        Color front = color;
        for (auto& c : front) c *= opacity;
        return quantize(mixColor(front, base, hidden > .5f ? hidden : 0));
      }
      return quantize(normal(base, color, opacity));
    }
  };

  std::vector<Panel> panels_;
  AnimatedValue depth_, pitch_, yaw_, ring_;
  float tilt_, distance_, fov_;

 public:
  void read(MediaArchive& archive) {
    int count;
    archive.record(count, tilt_, distance_, fov_);
    checkMedia(count > 0 && count <= 32 && std::abs(tilt_) <= 360 &&
               distance_ > 0 && distance_ <= 16384 && fov_ >= 1 && fov_ <= 160);
    depth_.read(archive, 0, 16384, false, AnimatedValue::Spatial::Depth);
    for (auto* a : {&pitch_, &yaw_, &ring_}) a->read(archive, -36000, 36000, true);
    panels_.resize(count);
    for (auto& p : panels_) p.read(archive);
  }

  void draw(const Sampler& image, Pixels a, Pixels b, Output out, double t) const {
    const float aspect = float(image.width) / image.height;
    // Rotate the ring within the tilted parent before applying camera motion.
    const auto parent = Rotation3D::euler(pitch_.at(t), yaw_.at(t), tilt_)
        .append(Rotation3D::euler(0, ring_.at(t), 0));
    const float depth = depth_.at(t) + distance_;
    std::vector<Plane> planes;
    planes.reserve(panels_.size());
    for (const auto& p : panels_) {
      const float opacity = p.opacity.at(t), hidden = p.hide.at(t);
      if (hidden >= 1 || (!p.full && opacity == 0)) continue;
      const auto basis = parent.append(Rotation3D::euler(p.pitch.at(t), p.yaw.at(t), p.roll.at(t), p.spin.at(t)));
      const auto local = parent.apply(p.center * (1.f / halfCanvas));
      const auto center = (local + Vector{0, 0, depth / halfCanvas}) * halfCanvas;
      // Principal cards cover the viewport at the design camera distance.
      // Surrounding cards retain their physical dimensions as the aspect changes.
      constexpr float cover = 2.329f;
      const float scale = p.scale.at(t) * (p.full ? cover : 1.f);
      const auto right = basis.x * (p.width * scale * (p.full ? aspect : 1.f));
      const auto down = basis.y * (p.height * scale);
      planes.push_back({p, image, p.second ? b : a, center,
                        right + Vector{padding * .1f, 0, 0}, down + Vector{0, padding * .1f, 0},
                        opacity, hidden,
                        std::cos(p.angle*radians), std::sin(p.angle*radians), aspect});
    }
    const float factor = 2 * std::tan(fov_ * radians / 2) / image.height;
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      x = (x - image.width * .5f) * factor;
      y = (y - image.height * .5f) * factor;
      Color result{0, 0, 0, 255};
      for (const auto& plane : planes) result = plane.project(x, y, result);
      return result;
    });
  }
};

}  // namespace qcut::transitions::ae
