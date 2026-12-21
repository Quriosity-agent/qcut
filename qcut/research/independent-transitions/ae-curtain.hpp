#pragma once
#include "ae-curtain-grid.hpp"
#include "ae-blend.hpp"
#include "ae-transform.hpp"
#include "ae-fxaa.hpp"

namespace qcut::transitions::ae {
class Curtain {
  using Sample = CurtainGrid::Sample;
  using Buffer = std::vector<uint8_t>;
  std::vector<Sample> field_;
  Buffer cloth_, soft_, edge_;
  static float fifth(float v) { return v * v * v * v * v; }
  // Diffuse and grazing-light coefficients are calibrated on neutral cloth, before antialiasing.
  static Color shade(Color rgb, const Sample& p, float x, float y, float ratio) {
    float nx = p.nx * ratio, ny = p.ny * .194f, nz = 1 + p.nz * .046f;
    float inv = 1 / std::sqrt(std::max(1e-7f, nx * nx + ny * ny + nz * nz));
    nx *= inv;
    ny *= inv;
    nz *= inv;
    float vx = x * 1.085f, vy = -y * 1.332f, vz = 1 - 1.108f * p.depth;
    inv = 1 / std::sqrt(vx * vx + vy * vy + vz * vz);
    vx *= inv;
    vy *= inv;
    vz *= inv;
    constexpr float lx = .687f, ly = -.515f, lz = .512f;
    const float nl = std::max(0.f, nx * lx + ny * ly + nz * lz);
    const float nv = std::clamp(nx * vx + ny * vy + nz * vz, 0.f, 1.f);
    const float f = 1.398f + 1.23f * (lx * vx + ly * vy + lz * vz);
    float r = nl * (1 + f * fifth(1 - nv)) * (1 + f * fifth(1 - nl));
    float k = std::clamp(.77679f + .41146f * r, .77f, 1.4f);
    rgb[0] *= k;
    rgb[1] *= k * 1.006f;
    rgb[2] *= k * 1.0112f;
    return rgb;
  }
  static void filter(const Sampler& s, Pixels src, Output dst, bool vertical, float sigma) {
    int extent = std::min(96, int(std::ceil(sigma * 3)));
    std::array<float, 97> weights;
    float sum = 0;
    for (int j = 0; j <= extent; ++j) {
      weights[j] = std::exp(-.5f * j * j / (sigma * sigma));
      sum += (j ? 2 : 1) * weights[j];
    }
    for (int j = 0; j <= extent; ++j) weights[j] /= sum;
    parallelPass(s, dst, [&](float x, float y, size_t i) {
      const int p = vertical ? int(y) : int(x);
      int width = vertical ? s.height : s.width;
      int stride = vertical ? 4 * int(s.width) : 4;
      Color c{};
      for (int j = -extent; j <= extent; ++j) {
        const auto offset = std::ptrdiff_t(i) + stride * (std::clamp(p + j, 0, width - 1) - p);
        for (int k = 0; k < 4; ++k) c[k] += src[offset + k] * weights[std::abs(j)];
      }
      return c;
    });
  }
  CurtainGrid grid_;

 public:
  void read(MediaArchive& archive) { grid_.read(archive); }
  void draw(const Sampler& s, Pixels a, Pixels b, Output out, double time) {
    grid_.raster(s, time, field_);
    for (auto* buffer : {&cloth_, &soft_, &edge_}) buffer->resize(out.size());
    const float ratio = .881f * std::pow(float(s.height) / s.width, .956f);
    parallelPass(s, cloth_, [&](float x, float y, size_t i) {
      const auto& p = field_[i / 4];
      if (p.depth < -4) return Color{};
      auto rgb = texture(s, a, {p.u, p.v});
      return shade(rgb, p, (2 * x - s.width) / s.height, 1 - 2 * y / s.height, ratio);
    });
    const float sigma = std::max(.85f, std::min(s.width, s.height) / 150.f);
    // Defocus the silhouette separately so the moving folds keep the source detail.
    fxaa(s, cloth_, edge_);
    filter(s, edge_, soft_, false, sigma);
    filter(s, soft_, edge_, true, sigma);
    const float threshold = std::min(241.f, 127.5f + 175.f / sigma);
    parallelPass(s, out, [&](float, float, size_t i) {
      auto c = readColor(edge_, i);
      if (c[3] > threshold) c = readColor(cloth_, i);
      return normal(readColor(b, i), c);
    });
  }
};
}  // namespace qcut::transitions::ae
