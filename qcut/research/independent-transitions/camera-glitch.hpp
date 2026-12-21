#pragma once

#include "camera-optics.hpp"
#include "noise-sine.hpp"

namespace qcut::transitions::camera {
struct Glitch {
  float warp, frequency, time, scan, shift, mix;

  static Glitch at(double ms) {
    const float shape = quad(phaseAt(ms, 50, 950)) - quad(phaseAt(ms, 1000, 950));
    const float stripes = quad(phaseAt(ms, 200, 800)) - quad(phaseAt(ms, 1000, 800));
    return {.9f * shape, .8f + 1.6f * shape, 6 * quad(phaseAt(ms, 50, 1900)),
            .35f * stripes, .12f * stripes, quad(phaseAt(ms, 300, 1300))};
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
      for (auto& value : values) {
        float n = value * 43758.5453123f;
        value = n - std::floor(n);
      }
      return values;
    }();
    const float x = u * frequency * 6 + 12.37f + .8f * time;
    const float y = v * frequency * 6 + 45.19f + .8f * time;
    const int i = int(x) - 12 + 24 * (int(y) - 45);
    const float s = smoothStep(0, 1, x - int(x)), t = smoothStep(0, 1, y - int(y));
    return std::lerp(std::lerp(lattice[i], lattice[i + 1], s),
                     std::lerp(lattice[i + 24], lattice[i + 25], s), t);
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
    return {scale * (1 + p.x * factor), scale * (1 - p.y * factor), z, u, v, n};
  }

 public:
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
      if (std::abs(d) > 1e-6f) tris[count++] = {a, b, c, 1 / d};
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
        const float dx = x - p.x, dy = y - p.y;
        const float b1 = (dx * (r.y - p.y) - dy * (r.x - p.x)) * inv;
        const float b2 = (dy * (q.x - p.x) - dx * (q.y - p.y)) * inv;
        const float b0 = 1 - b1 - b2;
        if (b0 < 0 || b1 < 0 || b2 < 0) continue;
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
        const auto ca = Scene::sample(image, a, xx, yy);
        const auto cb = Scene::sample(image, b, xx, yy);
        color = mixColor(ca, cb, mix);
        // The transparent pass quantizes before the blend over opaque black.
        for (int k = 0; k < 3; ++k)
          color[k] = std::nearbyint(color[k] * gain * alpha) * alpha;
        color[3] = 255 * (alpha * alpha * alpha + 1 - alpha);
      }
      return color;
    });
    projectSquare(image, buf, out);
  }
};
}  // namespace qcut::transitions::camera
