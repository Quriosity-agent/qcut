#pragma once
#include "lua-optics.hpp"

namespace qcut::transitions {
struct SparkField {
  static float noise(float x, float y, float time) {
    const float u = std::floor(x), v = std::floor(y);
    x -= u;
    y -= v;
    auto dot = [&](int i, int j) {
      const auto g = LuaOptics::gradient(u + i, v + j, .3973f / .8031f, time);
      return g[0] * (x - i) + g[1] * (y - j);
    };
    auto q = [](float k) { return k * k * k * (10 + k * (6 * k - 15)); };
    return std::lerp(std::lerp(dot(0, 0), dot(1, 0), q(x)), std::lerp(dot(0, 1), dot(1, 1), q(x)), q(y));
  }
  static float gray(Color c) {
    return smoothStep(.5f, 1, (.299f * c[0] + .587f * c[1] + .114f * c[2]) / 255);
  }
  static float isolate(Color c, float threshold) {
    return std::clamp(5 * (.333f * (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]) / 65025 - threshold), 0.f,
                      1.f);
  }
};
}  // namespace qcut::transitions
