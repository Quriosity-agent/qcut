#pragma once

#include "camera-optics.hpp"
#include "noise-sine.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::camera {
struct Glitch {
  float warp, frequency, time, scan, shift, mix;

  static Glitch at(double ms) {
    const auto ease = [&](double delay, double span, int rank, int index) {
      return easedQuad(scriptTween(ms, delay, span, rank, index));
    };
    const double shape = ms <= 1010 ? ease(50, 950, 5, 0) : 1 - ease(1000, 950, 0, 1);
    const double stripes = ms <= 1010 ? ease(200, 800, 4, 2) : 1 - ease(1000, 800, 1, 3);
    return {float(.9 * shape), float(.8 + 1.6 * shape), float(6 * ease(50, 1900, 6, 5)),
            float(.35 * stripes), float(.12 * stripes), float(ease(300, 1300, 3, 4))};
  }

 private:
  float corner(float u, float v) const {
    static const auto lattice = [] {
      std::array<float, 24 * 24> values;
      for (int i = 0; i < int(values.size()); ++i) {
        const float x = 12 + i % 24, y = 45 + i / 24;
        // Reversing the fused operand changes which corners move.
        values[i] = std::fma(y, 311.7f, x * 127.1f);
      }
      noiseSine(values);
      for (auto& value : values) value *= 43758.5453123f;
      return values;
    }();
    // Metal folds time into the seed first. Rounding the full frequency
    // separately matters when a grazing face occupies only one scanline.
    const float step = frequency * 6;
    const float x = std::fma(u, step, std::fma(.8f, time, 12.37f));
    const float y = std::fma(v, step, std::fma(.8f, time, 45.19f));
    const int i = int(x) - 12 + 24 * (int(y) - 45);
    const float s = smoothStep(0, 1, x - int(x)), t = smoothStep(0, 1, y - int(y));
    // With h the unwrapped hashes, the shader's noise is mix(a, b, s) + (c - a) * t * (1 - s)
    // + (d - b) * s * t. Fast math factors out t and takes both differences from h before
    // the integer part is gone. Their rounding, up to 1/256, moves a corner visibly.
    const float* h = &lattice[i];
    const float a = h[0] - std::floor(h[0]), b = h[1] - std::floor(h[1]);
    const float ca = h[24] - (std::floor(h[24]) + a);
    const float twist = h[25] - (std::floor(h[25]) + ca + b);
    return std::fma(t, std::fma(s, twist, ca), std::fma(s, b - a, a));
  }

  struct Vertex {
    float x, y, z, u, v, noise;
  };

  Vertex vertex(Vec p, float u, float v) const {
    const float n = corner(u, v);
    // This thin box binds the unit-cube position to the normal input.
    const float k = 1 + (2 * n - 1) * warp * .6f;
    const float z = 1 / (10 - p.z * k * .01f);
    const float scale = Scene::extent * .5f;
    const float factor = 10 * k * z / std::tan(53.1f * pi / 360);
    // Rasterization starts from vertices on the 1/256 pixel grid.
    const auto snap = [](float value) { return std::nearbyint(value * 256) / 256; };
    return {snap(scale * (1 + p.x * factor)), snap(scale * (1 - p.y * factor)), z, u, v, n};
  }

  // Exact signed area on the vertex grid. A shared edge belongs to one triangle
  // only (top-left rule), so a face diagonal leaves neither holes nor overlaps.
  static float edge(const Vertex& a, const Vertex& b, float x, float y, float winding) {
    const double sign = winding < 0 ? -1 : 1;
    const double ex = sign * (double(b.x) - a.x), ey = sign * (double(b.y) - a.y);
    const double area = ex * (double(y) - a.y) - ey * (double(x) - a.x);
    return area == 0 && !(ey < 0 || (ey == 0 && ex > 0)) ? -1 : area;
  }

 public:
#ifdef QCUT_METAL_BOX
  depth::BoxInstance box() const {
    const depth::BoxView view{{0, 0, 10}};
    const auto tile = view.project({}, {X * 10, Y * 10, Z * .01f});
    // All six faces reuse the same four noise samples. Pass the corner lattice
    // alongside the fragment uniforms to keep the CPU and GPU warps in sync.
    return {tile.clip, {corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)},
            mix, warp, scan, time};
  }
#endif

  void render(const Sampler& image, Pixels a, Pixels b, Output out,
              std::vector<std::uint8_t>& buf) const {
    struct Triangle {
      Vertex a, b, c;
      float scale;
    };
    std::array<Triangle, 12> tris;
    int count = 0;
    auto add = [&](Vertex a, Vertex b, Vertex c) {
      const float d = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (d != 0) tris[count++] = {a, b, c, 1 / d};
    };
    auto face = [&](Vec n, Vec h, Vec v) {
      const auto tl = vertex((n - h + v) * .5f, 0, 1);
      const auto tr = vertex((n + h + v) * .5f, 1, 1);
      const auto bl = vertex((n - h - v) * .5f, 0, 0);
      const auto br = vertex((n + h - v) * .5f, 1, 0);
      // Only the two X faces use the opposite texture diagonal.
      if (n.x != 0) {
        add(tl, tr, br);
        add(tl, bl, br);
        return;
      }
      add(tl, tr, bl);
      add(br, bl, tr);
    };
    face(X, Z * -1, Y);
    face(X * -1, Z, Y);
    face(Y * -1, X, Z);
    face(Y, X, Z * -1);
    face(Z, X, Y);
    face(Z * -1, X * -1, Y);
    constexpr int side = Scene::extent;
    const Sampler surface(side, side);
    buf.resize(side * side * 4);
    ae::parallelPass(surface, buf, [&](float x, float y, std::size_t) {
      Color color{0, 0, 0, 255};
      float z = 0;
      for (int i = 0; i < count; ++i) {
        const auto& [p, q, r, inv] = tris[i];
        const float side0 = edge(q, r, x, y, inv), side1 = edge(r, p, x, y, inv);
        const float side2 = edge(p, q, x, y, inv);
        if (side0 < 0 || side1 < 0 || side2 < 0) continue;
        const float b1 = side1 * std::abs(inv), b2 = side2 * std::abs(inv);
        const float b0 = 1 - b1 - b2;
        const float w0 = b0 * p.z, w1 = b1 * q.z, w2 = b2 * r.z;
        if (w0 + w1 + w2 <= z) continue;
        z = w0 + w1 + w2;
        const float u = (w0 * p.u + w1 * q.u + w2 * r.u) / z;
        const float v = (w0 * p.v + w1 * q.v + w2 * r.v) / z;
        const float n = (w0 * p.noise + w1 * q.noise + w2 * r.noise) / z;
        const float s = std::sin((v + 1.8f * time) * 180);
        const float dx0 = (2 * n - 1) * warp;
        const float xx = (u + dx0 * .05f + shift * scan * (.5f + .5f * s)) * image.width;
        const float yy = (1 - v - dx0 * .03f) * image.height;
        const float gain = 1 + scan * (.4f * s - .4f);
        const float alpha = 1 - .15f * smoothStep(-1, 1, s) * scan;
        const auto ca = rgba8::sampleBytesXY(image, a, xx, yy);
        const auto cb = rgba8::sampleBytesXY(image, b, xx, yy);
        auto src = mixColor(ca, cb, mix);
        for (int k = 0; k < 3; ++k) src[k] *= gain;
        src[3] = 255 * alpha;
        // Every fragment that passes the depth test blends over the faces before it.
        color = mixColor(color, src, alpha);
        for (auto& channel : color) channel = rgba8::toByte(channel / 255);
      }
      // The finished layer is multiplied by its stored alpha once more.
      const float cover = color[3] / 255;
      for (auto& channel : color) channel *= cover;
      return color;
    });
    projectSquare(image, buf, out);
  }
};
}  // namespace qcut::transitions::camera
