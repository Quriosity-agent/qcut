#pragma once

#include <bit>
#include <cstdint>
#include <numbers>
#include <limits>
#include <optional>
#include <vector>

#include "ae-layers.hpp"
#include "clip-face.hpp"
#include "projected-pass.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::depth {

constexpr float pi = std::numbers::pi_v<float>;
struct Vec {
  float x, y, z;
  Vec operator+(Vec p) const { return {x + p.x, y + p.y, z + p.z}; }
  Vec operator-(Vec p) const { return {x - p.x, y - p.y, z - p.z}; }
  Vec operator*(float m) const { return {x * m, y * m, z * m}; }
  float dot(Vec p) const { return x * p.x + y * p.y + z * p.z; }
  // Rounds like clang's default contraction of dot() on ARM, whatever the compiler flags.
  float fusedDot(Vec p) const { return std::fma(z, p.z, std::fma(x, p.x, y * p.y)); }
  Vec cross(Vec p) const { return {y * p.z - z * p.y, z * p.x - x * p.z, x * p.y - y * p.x}; }
  Vec unit() const { return *this * (1 / std::sqrt(fusedDot(*this))); }
  Vec yaw(float a) const {
    const float c = std::cos(a), s = std::sin(a);
    return {x * c + z * s, y, z * c - x * s};
  }
  Vec roll(float a) const {
    const float c = std::cos(a), s = std::sin(a);
    return {x * c - y * s, x * s + y * c, z};
  }
  Vec pitch(float a) const {
    const float c = std::cos(a), s = std::sin(a);
    return {x, y * c - z * s, z * c + y * s};
  }
};
constexpr Vec X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};

struct ScreenEdge {
  std::int64_t a, b, c;
  bool covers(std::int64_t x, std::int64_t y) const { return a * x + b * y + c >= 0; }
};
enum class Composite { Premultiplied, Straight, Replace };
struct Face {
  Vec inverseDepth, u, v;
  Pixels pixels;
  float offset, gain, width, height, row;
  bool back;
  float left, right, top, bottom;
  std::array<ScreenEdge, 4> edges{};
  bool snapped = false;
  bool closed = false;
  bool invertedViewport = false;
  Composite blend = Composite::Premultiplied;
  std::array<Vec, 2> gradient{};
  Vec diagonal{};
  std::array<Vec, 2> origin{};
  // For each triangle: 1/w, u/w, v/w and depth, linear in the snapped screen position.
  using Plane = std::array<double, 3>;
  std::array<std::array<Plane, 4>, 2> planes{};
  Plane seam{};
};

enum class DepthTest { Less, LessEqual };

class Scene {
  std::vector<Face> faces_;
  using Mask = std::vector<std::uint16_t>;
  std::uint16_t limit_;
  Composite composite_;
  bool multi_;
  DepthTest test_;
  float clearAlpha_;
  Vec eye_, right_, up_, forward_;
  bool snappedFilteredMix_ = false, rasterDepth_ = false, projectedOutput_ = false;
  // Half axes and center, as seen from the eye.
  using Model = std::array<Vec, 4>;
  std::optional<Model> box_;

 public:
  static constexpr float halfFov = 53.1f * pi / 360;

  explicit Scene(Vec eye, bool straight = false, bool multi = false)
      : Scene(eye, straight ? Composite::Straight : Composite::Premultiplied, 255, multi) {}
  Scene(Vec eye, Composite composite, float clearAlpha = 255, bool multi = false,
        std::uint16_t limit = 64, DepthTest test = DepthTest::Less)
      : limit_(limit), composite_(composite), multi_(multi), test_(test),
        clearAlpha_(clearAlpha), eye_(eye) {
    faces_.reserve(limit_);
    forward_ = eye.unit() * -1;
    right_ = forward_.cross(Y).unit();
    up_ = right_.cross(forward_) * std::tan(halfFov);
    right_ = right_ * std::tan(halfFov);
  }
  void add(Pixels pixels, Vec center, Vec horizontal, Vec vertical, float width = 1,
           float offset = 0, float gain = 1, bool doubleSided = false, float height = 1,
           float row = 0, ClipFace clip = {}) {
    const auto n = horizontal.cross(vertical);
    const auto rel = eye_ - center;
    const float plane = n.dot(rel);
    if (std::abs(plane) < 1e-7f || (plane < 0 && !doubleSided)) return;
    // Inverse depth and both texture numerators are linear in camera ray direction.
    const Vec d = n * (-1 / plane);
    auto coeff = [&](Vec axis) { return (axis + d * axis.dot(rel)) * (.5f / axis.dot(axis)); };
    if (faces_.size() == limit_) throw std::length_error("Too many perspective faces");
    // Axis-aligned edges follow the half-open coverage rule after 1/256-pixel snapping.
    auto edge = [&](Vec eq) {
      const float x = eq.dot(right_), y = -eq.dot(up_);
      const float shift = 1.f / (256 * extent);
      if (y == 0) return x * shift;
      if (x == 0) return -y * shift;
      return 0.f;
    };
    const auto u = coeff(horizontal), v = coeff(vertical);
    faces_.push_back({d, u, v, pixels, offset, gain, width, height, row, plane < 0,
                      edge(d * .5f + u), edge(d * .5f - u), edge(d * .5f - v), edge(d * .5f + v)});
    faces_.back().blend = composite_;
    if (!multi_) projectEdges(faces_.back(), horizontal, vertical, rel, clip);
  }

 private:
  // The rasteriser interpolates between the snapped vertices, not the exact ones.
  // The quad splits along its diagonal from the top right to the bottom left.
  static void interpolate(Face& face, const std::array<ScreenPoint, 4>& verts,
                          const std::array<double, 4>& weight, const std::array<float, 4>& depth) {
    std::array<bool, 2> kept{};
    for (int t = 0; t < 2; ++t) {
      const int k[] = {2 * t + 1, (2 * t + 2) & 3, 3 - 2 * t};
      const auto o = verts[k[0]], p = verts[k[1]], q = verts[k[2]];
      const auto px = p.x - o.x, py = p.y - o.y, qx = q.x - o.x, qy = q.y - o.y;
      const auto area = px * qy - qx * py;
      kept[t] = face.back ? area < 0 : area > 0;
      if (!kept[t]) continue;
      for (int m = 0; m < 4; ++m) {
        auto value = [&](int i) {
          if (m == 3) return double(depth[i]);
          return (m == 0 || (m == 1 ? i == 1 || i == 2 : i >= 2)) * weight[i];
        };
        const double base = value(k[0]), dp = value(k[1]) - base, dq = value(k[2]) - base;
        const double x = (dp * qy - dq * py) / area, y = (dq * px - dp * qx) / area;
        face.planes[t][m] = {x, y, base - x * o.x - y * o.y};
      }
    }
    // Snapping can fold or flatten one triangle of a nearly edge-on quad. Every covered
    // pixel then lies in the other, so 1/w always stays between the vertex values.
    if (!kept[0] && !kept[1]) return;
    if (!kept[0]) face.planes[0] = face.planes[1];
    if (!kept[1]) face.planes[1] = face.planes[0];
    const double dx = verts[3].x - verts[1].x, dy = verts[3].y - verts[1].y;
    const double side = (verts[2].x - verts[1].x) * dy > (verts[2].y - verts[1].y) * dx ? 1 : -1;
    face.seam = {side * dy, -side * dx, side * (verts[1].y * dx - verts[1].x * dy)};
  }

  // Depth of a corner after the vertex stage: one combined matrix takes it from the model to
  // OpenGL clip space, the shader moves z to Metal's range, and a rounded 1/w scales it. Every
  // step rounds to float. All sides of a box get the same depth at a corner they share.
  float cornerDepth(const Model& model, Vec ray) const {
#ifdef __clang__
#pragma clang fp contract(off)
#endif
    constexpr float nearPlane = .1f, farPlane = 10000;
    constexpr float scale = (farPlane + nearPlane) / (farPlane - nearPlane);
    constexpr float offset = -2 * nearPlane * farPlane / (farPlane - nearPlane);
    float w = forward_.fusedDot(model[3]), z = scale * w + offset;
    for (int i = 0; i < 3; ++i) {
      const float side = (ray - model[3]).dot(model[i]) < 0 ? -1 : 1;
      const float step = side * forward_.fusedDot(model[i]);
      w += step;
      z += scale * step;
    }
    return (z + w) * .5f * (1 / w);
  }

  // Quantize both endpoints before testing the edge. A bias on the horizontal
  // or vertical axis alone leaves cracks along shared, sloped silhouettes.
  void projectEdges(Face& face, Vec horizontal, Vec vertical, Vec rel, ClipFace clip) const {
    std::array<ScreenPoint, 4> verts{};
    std::array<Vec, 4> screen{};
    std::array<double, 4> weight{};  // 1/w
    std::array<float, 4> corner{};
    face.invertedViewport = clip.matrix != nullptr;
    for (int i = 0; i < 4; ++i) {
      if (clip.matrix) {
        if (!clip.project(i, extent, verts[i], weight[i], corner[i])) return;
        continue;
      }
      auto ray = horizontal * (i == 1 || i == 2 ? 1 : -1) + vertical * (i >= 2 ? -1 : 1) - rel;
      const float distance = forward_.fusedDot(ray);
      if (distance < .1f) return;
      weight[i] = 1. / distance;
      if (rasterDepth_)
        corner[i] = cornerDepth(box_.value_or(Model{horizontal, vertical, {}, rel * -1}), ray);
      const float x = ray.fusedDot(right_) / (distance * right_.fusedDot(right_));
      const float y = ray.fusedDot(up_) / (distance * up_.fusedDot(up_));
      // Near-clipped and extreme projections retain the ray test. This limit
      // keeps products of 8-bit subpixel coordinates within signed 64 bits.
      if (!(std::abs(x) <= 1024 && std::abs(y) <= 1024)) return;
      verts[i] = {std::llround((1 + x) * (extent * 128)), std::llround((1 - y) * (extent * 128))};
      if (test_ == DepthTest::LessEqual)
        screen[i] = {float(verts[i].x), float(verts[i].y), depthValue(1 / distance)};
    }
    // A quad that snaps to a single point has no edge to reject pixels. It keeps the ray test.
    if (std::count(verts.begin(), verts.end(), verts[0]) == 4) return;

    // Parallel cube faces can differ by one depth bin across a single quad.
    // Fit depth in screen space after snapping, separately for each triangle.
    if (test_ == DepthTest::LessEqual) {
      const auto a = screen[0], b = screen[2];
      face.diagonal = {b.y - a.y, a.x - b.x, a.y * b.x - a.x * b.y};
      if (face.back) face.diagonal = face.diagonal * -1;
      for (int i = 0; i < 2; ++i) {
        const auto q = screen[2 * i], r = screen[2 * i + 1], t = screen[2 - 2 * i];
        const Vec normal = (r - q).cross(t - q);
        if (normal.z == 0) return;
        Vec g = normal * (-1 / normal.z);
        g.z = 0;
        // Evaluate relative to the first vertex's tile to retain subpixel precision.
        constexpr float span = extent * 256 / grid;
        face.origin[i] = {std::floor(q.x / span) * span, std::floor(q.y / span) * span, 0};
        g.z = q.z - g.dot(q - face.origin[i]);
        face.gradient[i] = g;
      }
    }

    if (snappedFilteredMix_) interpolate(face, verts, weight, corner);
    for (int i = 0; i < 4; ++i) {
      auto a = verts[i], b = verts[(i + 1) & 3];
      if (face.back) std::swap(a, b);
      auto dx = b.x - a.x, dy = b.y - a.y;
      face.edges[i] = {-dy, dx, a.x * b.y - a.y * b.x - (dy > 0 || (dy == 0 && dx > 0))};
    }
    face.snapped = true;
  }

 public:
  void setBlend(Composite mode) { composite_ = mode; }

  void box(Pixels src, Vec origin, Vec dx, Vec dy, Vec dz, float width = 1, float offset = 0,
           float gain = 1, float height = 1, float row = 0, const ClipMatrix* clip = nullptr) {
    const auto start = faces_.size();
    box_ = {dx, dy, dz, origin - eye_};
    auto side = [&](unsigned index, Vec offset3d, Vec u, Vec v) {
      add(src, origin + offset3d, u, v, width, offset, gain, true, height, row, {clip, index});
    };
    side(0, dx, dz * -1, dy);
    side(1, dx * -1, dz, dy);
    side(2, dy * -1, dx, dz);
    side(3, dy, dx, dz * -1);
    side(4, dz, dx, dy);
    side(5, dz * -1, dx * -1, dy);
    box_.reset();
    // At grazing incidence both surfaces of a thin solid may quantize to
    // identical depth. An exterior viewer only sees its front-facing surface.
    const auto relative = eye_ - origin;
    auto outside = [&](Vec axis) { return std::abs(relative.dot(axis)) > axis.dot(axis); };
    if (outside(dx) || outside(dy) || outside(dz))
      for (auto i = start; i < faces_.size(); ++i) faces_[i].closed = true;
  }

  static Color sampleLinear(const Sampler& size, Pixels src, float x, float y) {
    return size.sampleXY(src, projection::snap(x), projection::snap(y));
  }

  static Color sample(const Sampler& size, Pixels src, float x, float y) {
    auto color = sampleLinear(size, src, x, y);
    for (auto& k : color) k = std::floor(projection::biased(k));
    return color;
  }

  // Opt in before adding the first face, to shade like the GPU. Faces then interpolate
  // picture coordinates between their snapped vertices, and the material mixes filtered
  // texels, which keep 1/16 byte. Only the store to the RGBA8 surface rounds.
  void useSnappedFilteredMix() { snappedFilteredMix_ = true; }
  // Opt in as well, to hide surfaces like the GPU: with its rounding of depth, and with the
  // rear sides of closed boxes in the depth test. Where two sides meet or cross within one
  // step of depth, the rounding decides which one shows, sometimes for a whole pixel column.
  void useRasterDepth() { rasterDepth_ = true; }
  // draw() may leave unused texels in its intermediate buffer untouched.
  void useProjectedOutput() { projectedOutput_ = true; }
  Color texture(const Sampler& size, Pixels src, float x, float y) const {
    return snappedFilteredMix_ ? rgba8::sampleBytesXY(size, src, x, y) : sample(size, src, x, y);
  }

  // Each scene uses a fixed square target and only then scales to the project.
  static constexpr int extent = 1024;

 private:
  struct Point {
    float z = 0;
    Color color{0, 0, 0, 255};
    float depth = 1;
  };
  template <class Material>
  Color shade(const Material& shader, const Face& f, Vec ray) const {
    const float inv = 1 / std::max(1e-8f, f.inverseDepth.dot(ray));
    const float u = (.5f + f.u.dot(ray) * inv) * f.width + f.offset;
    const float v = (.5f - f.v.dot(ray) * inv) * f.height + f.row;
    return shader(f, u, v);
  }
  float store(float byte) const {
    return snappedFilteredMix_ ? rgba8::toByte(byte / 255) : std::nearbyint(byte);
  }
  void blend(Point& point, const Color& src, float z, Composite mode) const {
    point.z = z;
    if (mode == Composite::Replace) {
      for (unsigned k = 0; k < 4; k++) point.color[k] = store(src[k]);
      return;
    }
    const float a = src[3] / 255;
    for (unsigned k = 0; k < 4; k++) {
      const float value = src[k] * (mode == Composite::Straight ? a : 1);
      point.color[k] = std::min(255.f, store(value + (1 - a) * point.color[k]));
    }
  }
  static bool includes(const Face& f, Vec ray, float z) {
    float u = f.u.dot(ray), v = f.v.dot(ray);
    return u >= -z * .5f - f.left && u < z * .5f + f.right && v >= -z * .5f - f.bottom &&
           v < z * .5f + f.top;
  }
  // Clip planes at 0.1 and 10000 determine the depth-buffer rounding of touching faces.
  static float depthValue(float inverseZ) { return 1.00001f - inverseZ * .100001f; }
  static bool parallel(Vec a, Vec b) {
    const auto n = a.cross(b);
    return n.dot(n) <= std::numeric_limits<float>::epsilon() * a.dot(a) * b.dot(b);
  }
  bool visible(float z, float previous) const {
    if (!(z > 0 && z <= 10)) return false;
    if (test_ == DepthTest::LessEqual) return depthValue(z) <= depthValue(previous);
    return z > previous && depthValue(z) < depthValue(previous);
  }
  template <class Material>
  Color shadeSnapped(const Material& shader, const Face& f, double x, double y) const {
    auto at = [&](const Face::Plane& p) { return p[0] * x + p[1] * y + p[2]; };
    const auto& [w, u, v, depth] = f.planes[at(f.seam) < 0];
    const double inv = 1 / at(w);
    return shader(f, float(at(u) * inv * f.width + f.offset), float(at(v) * inv * f.height + f.row));
  }
  // The rasteriser holds one float depth for the corner of each block of 32 pixels, rounded
  // to nearest. It adds the slope from there and rounds down.
  static float blockDepth(const Face& f, std::int64_t x, std::int64_t y) {
    constexpr std::int64_t span = 32 * 256;
    const auto& plane = f.planes[f.seam[0] * x + f.seam[1] * y + f.seam[2] < 0][3];
    // Box materials flip Y after rasterization. Their depth tile starts at the lower edge.
    const std::int64_t left = x / span * span, top = (y / span + f.invertedViewport) * span;
    const float corner = plane[0] * left + plane[1] * top + plane[2];
    const double exact = corner + plane[0] * (x - left) + plane[1] * (y - top);
    const float depth = exact;
    // Depth is positive here, so one bit pattern less is one step down.
    return depth > exact ? std::bit_cast<float>(std::bit_cast<std::uint32_t>(depth) - 1) : depth;
  }
  template <class Material>
  Color raster(const Material& shader, Vec ray, const Mask& mask, std::int64_t sx,
               std::int64_t sy, bool opaque) const {
    Point p;
    const Face *previous = nullptr, *nearest = nullptr;
    const Vec screen{float(sx), float(sy), 1};
    auto depth = [&](const Face& face) {
      const auto i = face.diagonal.dot(screen) < 0;
      // Approximate the observed 32-pixel blocks of equal depth. Evaluate both
      // planes at its center to avoid alternating depth bins on a shared edge.
      constexpr std::int64_t span = 32 * 256;
      const Vec center{float(sx / span * span + span / 2), float(sy / span * span + span / 2), 1};
      return face.gradient[i].dot(center - face.origin[i]);
    };
    auto paint = [&](const Face& f, float z) {
      const bool snapped = f.seam != Face::Plane{};
      blend(p, snapped ? shadeSnapped(shader, f, sx, sy) : shade(shader, f, ray), z, f.blend);
    };
    p.color[3] = clearAlpha_;
    for (auto idx : mask) {
      const auto& f = faces_[idx];
      const float z = f.inverseDepth.dot(ray);
      if (test_ == DepthTest::Less && !rasterDepth_ && !visible(z, p.z)) continue;
      if (f.snapped) {
        if (!f.edges[0].covers(sx, sy) || !f.edges[1].covers(sx, sy) ||
            !f.edges[2].covers(sx, sy) || !f.edges[3].covers(sx, sy))
          continue;
      } else if (!includes(f, ray, z))
        continue;
      if (test_ == DepthTest::LessEqual) {
        if (!(z > 0 && z <= 10)) continue;
        const bool comparePlanes = previous && previous->snapped && f.snapped &&
                                   parallel(previous->inverseDepth, f.inverseDepth);
        if (comparePlanes) {
          // Refine ties with the ray only if both depth estimates agree on a tie.
          const float a = depth(f), b = depth(*previous);
          if (a > b || (a == b && depthValue(z) == depthValue(p.z) && z < p.z)) continue;
        } else if (!visible(z, p.z)) continue;
        previous = &f;
      } else if (rasterDepth_) {
        const float rounded = f.seam != Face::Plane{} ? blockDepth(f, sx, sy) : depthValue(z);
        if (!(z > 0 && z <= 10 && rounded < p.depth)) continue;
        p.depth = rounded;
        nearest = &f;
        if (opaque) continue;
      }
      paint(f, z);
    }
    // Opaque input shows only the nearest side.
    if (opaque && nearest) paint(*nearest, p.z);
    return p.color;
  }
  template <class Material>
  Color antialias(const Material& shader, Vec ray, const Mask& mask) const {
    // Four depth/coverage values share the fragment shader result at pixel center.
    constexpr float scale = 1.f / (4 * extent);
    const Vec a = (up_ * 3 + right_) * scale, b = (right_ * 3 - up_) * scale;
    const std::array<Vec, 4> rays{ray + a, ray + b, ray - b, ray - a};
    std::array<Point, 4> pixels{};
    for (auto& p : pixels) p.color[3] = clearAlpha_;
    for (auto idx : mask) {
      const auto& f = faces_[idx];
      bool shaded = false;
      Color color{};
      for (unsigned i = 0; i < 4; i++) {
        auto& p = pixels[i];
        const float z = f.inverseDepth.dot(rays[i]);
        if (test_ == DepthTest::LessEqual ? !visible(z, p.z) : (z <= p.z || z > 10)) continue;
        if (!includes(f, rays[i], z)) continue;
        if (!shaded) {
          color = shade(shader, f, ray);
          shaded = true;
        }
        blend(p, color, z, f.blend);
      }
    }
    Color result{};
    for (auto& p : pixels)
      for (unsigned k = 0; k < 4; k++) result[k] += p.color[k] * .25f;
    return result;
  }

  static constexpr int grid = 16;
  std::array<Mask, grid * grid> tiles(bool cullRear) const {
    // Each edge test is affine in screen space. Reject a tile only if the whole tile
    // lies outside one edge. Keep draw order for overlapping alpha.
    std::array<Mask, grid * grid> masks{};
    for (std::size_t index = 0; index < faces_.size(); ++index) {
      const auto& f = faces_[index];
      if (cullRear && f.blend != Composite::Replace && f.closed && f.back) continue;
      const Vec d = f.inverseDepth * .5f;
      for (int y = 0; y < grid; ++y) {
        for (int x = 0; x < grid; ++x) {
          const Vec center =
              forward_ + right_ * ((2.f * x + 1) / grid - 1) + up_ * (1 - (2.f * y + 1) / grid);
          auto inside = [&](Vec edge, float bias) {
            const float span = (std::abs(edge.dot(right_)) + std::abs(edge.dot(up_))) / grid;
            return edge.dot(center) >= -span - bias - 1e-6f;
          };
          if (inside(d + f.u, f.left) && inside(d - f.u, f.right) && inside(d + f.v, f.bottom) &&
              inside(d - f.v, f.top))
            masks[y * grid + x].push_back(index);
        }
      }
    }
    return masks;
  }

 public:
  void draw(const Sampler& image, Output out, std::vector<std::uint8_t>& buf, bool opaque) const {
    draw(image, out, buf, opaque, [&](const Face& f, float u, float v) {
      auto c = texture(image, f.pixels, u * image.width, v * image.height);
      for (unsigned k = 0; k < 3; ++k) c[k] *= f.gain;
      return c;
    });
  }
  template <class Material>
  void draw(const Sampler& image, Output out, std::vector<std::uint8_t>& buf, bool opaque,
            const Material& shader) const {
    drawSquare(buf, opaque, shader, projectedOutput_ ? image : Sampler(extent, extent));
    projectSquare<extent>(image, buf, out);
  }

  template <class Material>
  void drawSquare(std::vector<std::uint8_t>& buf, bool opaque, const Material& shader,
                  const Sampler& target = Sampler(extent, extent)) const {
    buf.resize(extent * extent * 4);
    // Closed boxes hide their rear faces only when every input pixel is opaque.
    const auto masks = tiles(opaque && !rasterDepth_);
    projectedPass<extent>(target, buf, [&](float x, float y, std::size_t) {
      Vec ray = forward_ + right_ * (2 * x / extent - 1) + up_ * (1 - 2 * y / extent);
      const auto& mask = masks[int(y) / (extent / grid) * grid + int(x) / (extent / grid)];
      if (multi_) return antialias(shader, ray, mask);
      return raster(shader, ray, mask, x * 256, y * 256, opaque);
    });
  }
};
}  // namespace qcut::transitions::depth
