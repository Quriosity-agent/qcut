#pragma once

#include "ae-vat-values.hpp"

namespace qcut::transitions::ae {

struct PeelVertex {
  float x, y, z, nx, ny, nz, u, v;
  float tx = 0, ty = 0, tz = 0, bx = 0, by = 0, bz = 0;

  void setTangent(float x, float y, float z) {
    checkMedia(std::abs(x * x + y * y + z * z - 1) < .001f);
    tx = x;
    ty = y;
    tz = z;
    bx = ny * tz - nz * ty;
    by = nz * tx - nx * tz;
    bz = nx * ty - ny * tx;
    const float length = std::sqrt(bx * bx + by * by + bz * bz);
    checkMedia(length > 1e-6f);
    bx /= length;
    by /= length;
    bz /= length;
  }
};

inline void peelFrame(MediaArchive& archive, MediaArchive::Texture& plate, double progress,
                      std::vector<PeelVertex>& vertices, bool material = false) {
  constexpr int poses = 83;
  constexpr std::size_t triangles = 3178, components = 8;
  const std::size_t stride = components + (material ? 3 : 0);
  checkMedia(std::isfinite(progress) && progress >= 0 && progress <= 1 &&
             plate.frames.size() == poses && plate.size.width == stride * 3 &&
             plate.size.height == triangles);
  const int index = std::min(int(progress * poses), poses - 1);
  const auto bytes = archive.fetch(plate, index);
  vertices.resize(3 * triangles);
  checkMedia(bytes.size() == vertices.size() * stride * sizeof(float));
  const auto* p = bytes.data();
  for (auto& vertex : vertices) {
    const auto [x, y, z, nx, ny, nz, u, v] = vatValues<components>(p);
    const float norm = nx * nx + ny * ny + nz * nz;
    checkMedia(std::abs(norm - 1) < .001f);
    vertex = {x, y, z, nx, ny, nz, u, v};
    p += components * sizeof(float);
    if (material) {
      const auto [tx, ty, tz] = vatValues<3>(p);
      vertex.setTangent(tx, ty, tz);
      p += 3 * sizeof(float);
    }
  }
}

}  // namespace qcut::transitions::ae
