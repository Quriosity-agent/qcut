#pragma once

#include <numbers>

#include "ae-layers.hpp"

namespace qcut::transitions::depth {

constexpr float pi = std::numbers::pi_v<float>;
struct Vec {
  float x, y, z;
  Vec operator+(Vec p) const { return {x + p.x, y + p.y, z + p.z}; }
  Vec operator-(Vec p) const { return {x - p.x, y - p.y, z - p.z}; }
  Vec operator*(float m) const { return {x * m, y * m, z * m}; }
  float dot(Vec p) const { return x * p.x + y * p.y + z * p.z; }
  Vec cross(Vec p) const { return {y * p.z - z * p.y, z * p.x - x * p.z, x * p.y - y * p.x}; }
  Vec unit() const { return *this * (1 / std::sqrt(dot(*this))); }
  Vec yaw(float a) const {
    const float c = std::cos(a), s = std::sin(a);
    return {x * c + z * s, y, z * c - x * s};
  }
  Vec pitch(float a) const {
    const float c = std::cos(a), s = std::sin(a);
    return {x, y * c - z * s, z * c + y * s};
  }
};
constexpr Vec X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};

struct Face {
  Vec inverseDepth, u, v;
  Pixels pixels;
  float offset, gain, width;
  bool back;
  float left, right, top, bottom;
};

class Scene {
  std::array<Face, 48> faces_{};
  std::size_t count_ = 0;
  bool straight_, multi_;
  Vec eye_, right_, up_, forward_;

 public:
  explicit Scene(Vec eye, bool straight = false, bool multi = false)
      : straight_(straight), multi_(multi), eye_(eye) {
    constexpr float half = 53.1f * pi / 360;
    forward_ = eye.unit() * -1;
    right_ = forward_.cross(Y).unit();
    up_ = right_.cross(forward_) * std::tan(half);
    right_ = right_ * std::tan(half);
  }
  void add(Pixels pixels, Vec center, Vec horizontal, Vec vertical, float width = 1,
           float offset = 0, float gain = 1, bool doubleSided = false) {
    const auto n = horizontal.cross(vertical);
    const auto rel = eye_ - center;
    const float plane = n.dot(rel);
    if (std::abs(plane) < 1e-7f || (plane < 0 && !doubleSided)) return;
    // Inverse depth and both texture numerators are linear in camera ray direction.
    const Vec d = n * (-1 / plane);
    auto coeff = [&](Vec axis) { return (axis + d * axis.dot(rel)) * (.5f / axis.dot(axis)); };
    if (count_ == faces_.size()) throw std::length_error("Too many perspective faces");
    // Axis-aligned edges follow the half-open coverage rule after 1/256-pixel snapping.
    auto edge = [&](Vec eq) {
      const float x = eq.dot(right_), y = -eq.dot(up_);
      const float shift = 1.f / (256 * extent);
      if (y == 0) return x * shift;
      if (x == 0) return -y * shift;
      return 0.f;
    };
    const auto u = coeff(horizontal), v = coeff(vertical);
    faces_[count_++] = {d,
                        u,
                        v,
                        pixels,
                        offset,
                        gain,
                        width,
                        plane < 0,
                        edge(d * .5f + u),
                        edge(d * .5f - u),
                        edge(d * .5f - v),
                        edge(d * .5f + v)};
  }

  void box(Pixels src, Vec origin, Vec dx, Vec dy, Vec dz) {
    add(src, origin + dx, dz * -1, dy, 1, 0, 1, true);
    add(src, origin - dx, dz, dy, 1, 0, 1, true);
    add(src, origin - dy, dx, dz, 1, 0, 1, true);
    add(src, origin + dy, dx, dz * -1, 1, 0, 1, true);
    add(src, origin + dz, dx, dy, 1, 0, 1, true);
    add(src, origin - dz, dx * -1, dy, 1, 0, 1, true);
  }

 private:
  static Color sample(const Sampler& size, Pixels src, float x, float y) {
    auto color = size.sampleXY(src, std::nearbyint(x * 256) / 256, std::nearbyint(y * 256) / 256);
    for (auto& k : color) k = std::floor(k + (k < 128 ? 17.f : 15.f) / 32);
    return color;
  }
  // Each scene uses a fixed square target and only then scales to the project.
  static constexpr int extent = 1024;
  struct Point {
    float z = 0;
    Color color{0, 0, 0, 255};
  };
  Color shade(const Sampler& image, const Face& f, Vec ray) const {
    const float inv = 1 / std::max(1e-8f, f.inverseDepth.dot(ray));
    const float u = (.5f + f.u.dot(ray) * inv) * f.width + f.offset;
    const float v = .5f - f.v.dot(ray) * inv;
    auto c = sample(image, f.pixels, u * image.width, v * image.height);
    for (unsigned k = 0; k < 3; ++k) c[k] *= f.gain;
    return c;
  }
  void blend(Point& point, const Color& src, float z) const {
    point.z = z;
    const float a = src[3] / 255;
    for (unsigned k = 0; k < 4; k++) {
      const float value = src[k] * (straight_ ? a : 1);
      point.color[k] = std::min(255.f, std::nearbyint(value + (1 - a) * point.color[k]));
    }
  }
  static bool includes(const Face& f, Vec ray, float z) {
    float u = f.u.dot(ray), v = f.v.dot(ray);
    return u >= -z * .5f - f.left && u < z * .5f + f.right && v >= -z * .5f - f.bottom &&
           v < z * .5f + f.top;
  }
  // Clip planes at 0.1 and 10000 determine the depth-buffer rounding of touching faces.
  static float depthValue(float inverseZ) { return 1.00001f - inverseZ * .100001f; }
  Color raster(const Sampler& image, Vec ray) const {
    Point p;
    for (std::size_t j = 0; j < count_; ++j) {
      const auto& f = faces_[j];
      const float z = f.inverseDepth.dot(ray);
      if (z > p.z && z <= 10 && includes(f, ray, z) && depthValue(z) < depthValue(p.z))
        blend(p, shade(image, f, ray), z);
    }
    return p.color;
  }
  Color antialias(const Sampler& image, Vec ray) const {
    // Four depth/coverage values share the fragment shader result at pixel center.
    constexpr float scale = 1.f / (4 * extent);
    const Vec a = (up_ * 3 + right_) * scale, b = (right_ * 3 - up_) * scale;
    const std::array<Vec, 4> rays{ray + a, ray + b, ray - b, ray - a};
    std::array<Point, 4> pixels{};
    for (std::size_t j = 0; j < count_; ++j) {
      const auto& f = faces_[j];
      bool shaded = false;
      Color color{};
      for (unsigned i = 0; i < 4; i++) {
        auto& p = pixels[i];
        const float z = f.inverseDepth.dot(rays[i]);
        if (z <= p.z || z > 10 || !includes(f, rays[i], z)) continue;
        if (!shaded) {
          color = shade(image, f, ray);
          shaded = true;
        }
        blend(p, color, z);
      }
    }
    Color result{};
    for (auto& p : pixels)
      for (unsigned k = 0; k < 4; k++) result[k] += p.color[k] * .25f;
    return result;
  }

 public:
  void draw(const Sampler& image, Output out, std::vector<std::uint8_t>& buf, bool opaque) {
    const Sampler working(extent, extent);
    buf.resize(extent * extent * 4);
    // Closed boxes hide their rear faces only when every input pixel is opaque.
    if (opaque && straight_) {
      const auto end = std::remove_if(faces_.begin(), faces_.begin() + count_,
                                      [](const Face& f) { return f.back; });
      count_ = end - faces_.begin();
    }
    ae::parallelPass(working, buf, [&](float x, float y, std::size_t) {
      Vec ray = forward_ + right_ * (2 * x / extent - 1) + up_ * (1 - 2 * y / extent);
      return multi_ ? antialias(image, ray) : raster(image, ray);
    });
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      return sample(working, buf, x * extent / image.width, y * extent / image.height);
    });
  }
};
}  // namespace qcut::transitions::depth
