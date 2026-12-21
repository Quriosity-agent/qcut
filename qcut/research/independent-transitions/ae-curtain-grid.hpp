#pragma once
#include "ae-archive.hpp"
#include "ae-keyframes.hpp"
#include "ae-layers.hpp"
#include "ae-vat-values.hpp"

namespace qcut::transitions::ae {
struct CurtainGrid {
  struct Vertex {
    float x, y, z, nx, ny, nz;
  };
  struct Sample {
    float u, v, nx, ny, nz, depth;
  };

 private:
  std::vector<Vertex> data_;
  void load(Pixels bytes) {
    constexpr size_t count = 52 * 52 * 60;
    static_assert(sizeof(Vertex) == 6 * sizeof(float));
    checkMedia(bytes.size() == count * sizeof(Vertex));
    data_.resize(count);
    for (size_t i = 0; i < count; i++) {
      const auto v = vatValues<6>(bytes.data() + 24 * i);
      const float n2 = v[3] * v[3] + v[4] * v[4] + v[5] * v[5];
      checkMedia(n2 >= .98f && n2 <= 1.021f && std::abs(v[1]) <= .3f);
      const auto adjacent = [&](const Vertex& a) {
        checkMedia(std::abs(v[0] - a.x) <= .07f && std::abs(v[1] - a.y) <= .07f &&
                   std::abs(v[2] - a.z) <= .07f);
      };
      if (i % 52) adjacent(data_[i - 1]);
      if ((i / 52) % 52) adjacent(data_[i - 52]);
      data_[i] = {v[0], v[1], v[2], v[3], v[4], v[5]};
    }
  }

 public:
  void read(MediaArchive& archive) {
    auto tex = archive.readTexture();
    checkMedia(tex.frames.size() == 1 && tex.size.width == 312 && tex.size.height == 3120);
    load(archive.fetch(tex, 0));
  }
  void raster(const Sampler& s, double time, std::vector<Sample>& samples) const {
    constexpr int side = 52;
    // Exact midpoint ties use the earlier pose. Horizontal travel is in screen heights.
    const int index = std::clamp(int(std::ceil(std::clamp(time, 0., 2.1) * 60 / 2.1 - .5)), 0, 59);
    const float shift = .7f * Easing{1. / 6, 1. / 6, 5. / 6, 5. / 6}.sample(std::clamp(time / 2, 0., 1.));
    struct Point {
      float x, y;
      Sample value;
    };
    std::array<Point, side * side> pts;
    for (int i = 0; i < side * side; ++i) {
      auto p = data_[side * side * index + i];
      pts[i] = {.5f * ((1 + p.x) * s.width + shift * s.height),
                .5f * (1 - p.z) * s.height,
                {float(i % side) / 51, 1 - float(i / side) / 51, p.nx, p.nz, -p.ny, -p.y}};
    }
    samples.assign(s.width * s.height, Sample{0, 0, 0, 0, 0, -5});
    const auto triangle = [&](const Point& a, const Point& b, const Point& c) {
      float bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
      float det = bx * cy - by * cx;
      if (std::abs(det) < 1e-7f) return;
      int x0 = std::max(0, int(std::min({a.x, b.x, c.x})));
      int x1 = std::min(int(s.width), int(std::max({a.x, b.x, c.x})) + 1);
      int y0 = std::max(0, int(std::min({a.y, b.y, c.y})));
      int y1 = std::min(int(s.height), int(std::max({a.y, b.y, c.y})) + 1);
      for (int y = y0; y < y1; ++y)
        for (int x = x0; x < x1; ++x) {
          float dx = x + .5f - a.x, dy = y + .5f - a.y;
          float u = (cy * dx - cx * dy) / det, v = (-by * dx + bx * dy) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          auto& pt = samples[y * s.width + x];
          auto interp = [&](float Sample::* p) {
            return a.value.*p + (b.value.*p - a.value.*p) * u + (c.value.*p - a.value.*p) * v;
          };
          float depth = interp(&Sample::depth);
          if (depth <= pt.depth) continue;
          pt = {interp(&Sample::u),  interp(&Sample::v),  interp(&Sample::nx),
                interp(&Sample::ny), interp(&Sample::nz), depth};
        }
    };
    for (int i = 0; i < side * (side - 1); ++i) {
      if (i % side == side - 1) continue;
      triangle(pts[i + side], pts[i], pts[i + 1]);
      triangle(pts[i + side], pts[i + 1], pts[i + side + 1]);
    }
  }
};
}  // namespace qcut::transitions::ae
