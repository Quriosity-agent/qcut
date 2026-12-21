#pragma once

#include "ae-animated-value.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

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

    static Rotation3D euler(float pitch, float yaw, float spin) {
      const float cx = std::cos(pitch*radians), sx = std::sin(pitch*radians);
      const float cy = std::cos(yaw*radians), sy = std::sin(yaw*radians);
      const float cz = std::cos(spin*radians), sz = std::sin(spin*radians);
      return {{cy*cz, cx*sz + sx*sy*cz, sx*sz - cx*sy*cz},
              {-cy*sz, cx*cz - sx*sy*sz, sx*cz + cx*sy*sz}, {sy, -sx*cy, cx*cy}};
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
      scale.read(archive, .01, 32);
      for (auto* a : {&pitch, &yaw, &roll, &spin}) a->read(archive, -36000, 36000, true);
      opacity.read(archive, 0, 1);
      hide.read(archive, 0, 1);
    }
  };

  struct Plane {
    const Panel& p;
    const Sampler& image;
    Pixels src;
    Vector center, right, down;
    float opacity, hidden, cosine, sine, aspect;

    Color project(float x, float y, Color base) const {
      const float ax = right.x - x * right.z, ay = right.y - y * right.z;
      const float bx = down.x - x * down.z, by = down.y - y * down.z;
      const float det = ax * by - ay * bx;
      if (std::abs(det) < 1e-6f) return base;
      const float dx = x * center.z - center.x, dy = y * center.z - center.y;
      const float u = (dx * by - dy * bx) / det;
      const float v = (dy * ax - dx * ay) / det;
      if (std::abs(u) > .5f || std::abs(v) > .5f || center.z + u * right.z + v * down.z <= 0)
        return base;
      UV uv{.5f + u, .5f + v};
      if (!p.full) {
        const float du = uv.u - p.x, dv = 1 - uv.v - p.y;
        uv = {mirror(p.pivotX + (cosine * du - sine * dv / aspect) / p.zoom),
              1 - mirror(p.pivotY + (cosine * dv + sine * du * aspect) / p.zoom)};
      }
      const auto color = texture(image, src, uv);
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
    depth_.read(archive, 0, 16384);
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
      const auto basis = parent.append(Rotation3D::euler(p.pitch.at(t), p.yaw.at(t), p.roll.at(t) + p.spin.at(t)));
      const auto center = parent.apply(p.center) + Vector{0, 0, depth};
      // Principal cards cover the viewport at the design camera distance.
      // Surrounding cards retain their physical dimensions as the aspect changes.
      constexpr float cover = 2.329f;
      const float scale = p.scale.at(t) * (p.full ? cover : 1.f);
      const auto right = basis.x * (p.width * scale * (p.full ? aspect : 1.f));
      const auto down = basis.y * (p.height * scale);
      planes.push_back({p, image, p.second ? b : a, center, right, down, opacity, hidden,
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
