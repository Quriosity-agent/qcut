#pragma once

#include "ae-vat-values.hpp"

namespace qcut::transitions::ae {

struct PeelVertex {
  float x, y, z, nx, ny, nz, u, v;
};

inline void peelFrame(MediaArchive& archive, MediaArchive::Texture& plate, double progress,
                      std::vector<PeelVertex>& vertices) {
  constexpr int poses = 83;
  constexpr std::size_t triangles = 3178, components = 8;
  checkMedia(std::isfinite(progress) && progress >= 0 && progress <= 1 &&
             plate.frames.size() == poses && plate.size.width == components * 3 &&
             plate.size.height == triangles);
  const int index = std::min(int(progress * poses), poses - 1);
  const auto bytes = archive.fetch(plate, index);
  vertices.resize(3 * triangles);
  checkMedia(bytes.size() == vertices.size() * components * sizeof(float));
  const auto* p = bytes.data();
  for (auto& vertex : vertices) {
    const auto [x, y, z, nx, ny, nz, u, v] = vatValues<components>(p);
    const float norm = nx * nx + ny * ny + nz * nz;
    checkMedia(std::abs(norm - 1) < .001f);
    vertex = {x, y, z, nx, ny, nz, u, v};
    p += components * sizeof(float);
  }
}

}  // namespace qcut::transitions::ae
