#pragma once

#include "camera-scenes.hpp"
#include "projected-pass.hpp"

namespace qcut::transitions::camera {
inline void splitChannels(Pixels input, std::vector<std::uint8_t>& post, float dx, float dy,
                          float gain = 1) {
  constexpr int side = Scene::extent;
  const Sampler surface(side, side);
  post.resize(input.size());
  ae::parallelPass(surface, post, [&](float x, float y, std::size_t id) {
    auto c = readColor(input, id);
    if (c[3] == 0) return c;
    const float u = x - side * .5f, v = y - side * .5f;
    const float r = std::sqrt(u * u + v * v);
    c[0] = Scene::sample(surface, input, x + r * dx, y + r * dy)[0];
    c[2] = Scene::sample(surface, input, x - r * dx, y - r * dy)[2];
    for (unsigned k = 0; k < 3; ++k) c[k] = std::min(255.f, gain * c[k]);
    return c;
  });
}

inline void projectSquare(const Sampler& image, Pixels input, Output out) {
  depth::projectSquare<Scene::extent>(image, input, out);
}
}  // namespace qcut::transitions::camera
