#pragma once
#include "ae-curtain-grid.hpp"
#include "ae-curtain-shadow.hpp"

namespace qcut::transitions::ae {
class Curtain {
  using Sample = CurtainGrid::Sample;
  std::vector<Sample> field_;
  std::vector<std::uint8_t> cloth_, lower_;
  CurtainGrid grid_;
  CurtainMatte matte_;
  CurtainShadow shadow_;

  static float fifth(float v) { return v * v * v * v * v; }

  struct Light {
    float diffuse, specular, grazing;
  };
  static Light light(const Sample& p, float x, float y) {
    const float n = 1 / std::sqrt(p.nx * p.nx + p.ny * p.ny + p.nz * p.nz);
    const float nx = p.nx * n, ny = p.ny * n, nz = p.nz * n;
    // Orthographic projection still uses the camera at z=-.1 for surface lighting.
    const float depth = .9f - p.depth;
    const float v = 1 / std::sqrt(x * x + y * y + depth * depth);
    const float vx = -x * v, vy = -y * v, vz = depth * v;
    constexpr float pi = 3.14159265358979323846f;
    const float lx = -std::sin(52 * pi / 180) * std::cos(25 * pi / 180),
                ly = -std::sin(25 * pi / 180);
    const float lz = std::cos(52 * pi / 180) * std::cos(25 * pi / 180);
    const float nl = std::clamp(nx * lx + ny * ly + nz * lz, 0.f, 1.f);
    if (!nl) return {};
    const float nv = std::clamp(nx * vx + ny * vy + nz * vz, 0.f, 1.f);
    const float vl = std::clamp(vx * lx + vy * ly + vz * lz, -1.f, 1.f);
    const float f = 1.5f + vl;
    // Unit roughness collapses the GGX distribution and both Smith roots to constants.
    const float diffuse = (1 + f * fifth(1 - nv)) * (1 + f * fifth(1 - nl));
    const float specular = 127.5f / (nl + nv) / (4 * nl * nv + .001f);
    const float factor = nl * (6 / pi);
    return {factor * diffuse, factor * specular, fifth(1 - std::sqrt(.5f * (1 + vl)))};
  }

  static Color shade(Color src, Light l, float blend, float reflectance) {
    const float f0 = .16f * reflectance * reflectance;
    const float energy = 1 + f0 * (1 - f0) / (1 - (1 - f0) * (1 - f0) * 20 / 21);
    const float spec = l.specular * energy * (f0 + (1 - f0) * l.grazing);
    constexpr float tint[] = {.95294118f, .97860962f, 1.f};
    for (int c = 0; c < 3; ++c) {
      const float lit = (src[c] * l.diffuse + spec) * tint[c];
      src[c] = rgba8::toByte(std::lerp(src[c], lit, blend) / 255);
    }
    return src;
  }

 public:
  void read(MediaArchive& archive) { grid_.read(archive); }
  void draw(const Sampler& s, Pixels a, Pixels b, Output out, double time) {
    grid_.raster(s, time, field_);
    cloth_.resize(out.size());
    lower_.resize(out.size());
    parallelPass(s, cloth_, [&](float x, float y, size_t i) {
      const auto& p = field_[i / 4];
      if (p.depth < -4) {
        storeColor(lower_, i, {});
        return Color{};
      }
      const auto src = rgba8::sampleBytesXY(s, a, p.u * s.width, p.v * s.height);
      const auto l = light(p, (2 * x - s.width) / s.height, 1 - 2 * y / s.height);
      storeColor(lower_, i, shade(src, l, .3307393f, .04f));
      return shade(src, l, .22f, .02f);
    });
    matte_.prepare(s, cloth_);
    const auto small = CurtainShadow::dimensions(s);
    const auto blurred = shadow_.draw(s, small, lower_, matte_);
    parallelPass(s, out, [&](float x, float y, size_t i) {
      const float m = matte_.opacity(int(x), int(y), cloth_);
      auto top = readColor(cloth_, i);
      if (m == 1) return Color{top[0], top[1], top[2], 255};
      const auto layer = rgba8::sampleBytesXY(small, blurred, x * small.width / s.width,
                                              y * small.height / s.height);
      const auto base = quantize(normal(readColor(b, i), layer));
      if (!m) return base;
      top[3] = 255;
      for (auto& v : top) v = std::nearbyint(v * m);
      return normal(base, top);
    });
  }
};
}  // namespace qcut::transitions::ae
