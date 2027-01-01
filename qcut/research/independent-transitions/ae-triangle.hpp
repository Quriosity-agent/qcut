#pragma once

#include "sampling.hpp"
#include <limits>
#include <type_traits>

namespace qcut::transitions::ae {

struct MeshVertex {
  float x, y, u, v;
};

enum class MeshRaster { ExactUV, SnappedBottomLeft };

template <MeshRaster rule = MeshRaster::ExactUV, class Shader>
void rasterTriangle(const Sampler& image, Output dst, MeshVertex a, MeshVertex b, MeshVertex c,
                    Shader shade, int beginRow = 0,
                    int endRow = std::numeric_limits<int>::max()) {
  const int minY = std::max({0, beginRow, int(std::min({a.y, b.y, c.y}))});
  const int maxY = std::min({int(image.height), endRow, 1 + int(std::max({a.y, b.y, c.y}))});
  if (minY >= maxY) return;
  // A bottom-up GPU pass owns left and bottom ties and interpolates on the
  // same subpixel lattice used for coverage. Other meshes keep their exact UV plane.
  constexpr bool bottomLeft = rule == MeshRaster::SnappedBottomLeft;
  const auto snap = [](float x) { return std::nearbyint(x * 256) / 256; };
  const float x0 = snap(a.x), y0 = snap(a.y);
  const float ax = snap(b.x) - x0, ay = snap(b.y) - y0;
  const float bx = snap(c.x) - x0, by = snap(c.y) - y0;
  const float area = ax * by - ay * bx;
  if (area == 0) return;
  const float dx = bottomLeft ? ax : b.x - a.x, dy = bottomLeft ? ay : b.y - a.y;
  const float ex = bottomLeft ? bx : c.x - a.x, ey = bottomLeft ? by : c.y - a.y;
  const float det = dx * ey - dy * ex;
  if (std::abs(det) < 1e-8f) return;
  const float dir = area > 0 ? 1 : -1;
  const auto edge = [](float ux, float uy, float vx, float vy) {
    const bool ownsTie = (bottomLeft ? uy < 0 : uy > 0) || (uy == 0 && ux < 0);
    return ux * vy > uy * vx || (ux * vy == uy * vx && ownsTie);
  };
  const int minX = std::max(0, int(std::min({a.x, b.x, c.x})));
  const int maxX = std::min(int(image.width - 1), int(std::max({a.x, b.x, c.x})));
  for (int y = minY; y < maxY; ++y) {
    for (int x = minX; x <= maxX; ++x) {
      const float sx = x + .5f - x0, sy = y + .5f - y0;
      if (!edge(ax * dir, ay * dir, sx, sy) ||
          !edge((bx - ax) * dir, (by - ay) * dir, sx - ax, sy - ay) ||
          !edge(-bx * dir, -by * dir, sx - bx, sy - by))
        continue;
      const float px = bottomLeft ? sx : x + .5f - a.x, py = bottomLeft ? sy : y + .5f - a.y;
      const float p = (px * ey - py * ex) / det, q = (dx * py - dy * px) / det;
      const float u = a.u + (b.u - a.u) * p + (c.u - a.u) * q;
      const float v = a.v + (b.v - a.v) * p + (c.v - a.v) * q;
      const auto offset = 4 * (y * image.width + x);
      if constexpr (std::is_invocable_v<Shader&, float, float, std::size_t>)
        storeColor(dst, offset, shade(u, v, offset));
      else
        storeColor(dst, offset, shade(u, v));
    }
  }
}

}  // namespace qcut::transitions::ae
