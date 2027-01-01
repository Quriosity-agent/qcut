#pragma once

#include "ae-drop-shadow.hpp"
#include "ae-peel-mesh.hpp"
#include "ae-triangle.hpp"
#include "sequence-pipeline.hpp"
#include <optional>

namespace qcut::transitions {

class Peel {
  using Vertex = ae::PeelVertex;
  using Buffer = std::vector<std::uint8_t>;
  std::vector<Vertex> vertices_;
  std::vector<float> depth_;
  Buffer sheet_, mask_, temp_;
  ae::MediaArchive::Texture shadowMask_;
  std::optional<ae::MediaArchive::Texture> normalMap_;
  static constexpr float camera = .56367898f;
  static constexpr float near = .01f;
  static constexpr ae::DropShadow shadow{30, 45, 60, .6f};

  static Vertex lerp(Vertex a, Vertex b, float p) {
    return {std::lerp(a.x, b.x, p), std::lerp(a.y, b.y, p), std::lerp(a.z, b.z, p),
            std::lerp(a.nx, b.nx, p), std::lerp(a.ny, b.ny, p), std::lerp(a.nz, b.nz, p),
            std::lerp(a.u, b.u, p), std::lerp(a.v, b.v, p),
            std::lerp(a.tx, b.tx, p), std::lerp(a.ty, b.ty, p), std::lerp(a.tz, b.tz, p),
            std::lerp(a.bx, b.bx, p), std::lerp(a.by, b.by, p), std::lerp(a.bz, b.bz, p)};
  }

  // Clip at the near plane before dividing by depth. Folded corners can cross the camera.
  static int clip(const Vertex* input, std::array<Vertex, 4>& polygon) {
    int count = 0;
    Vertex a = input[2];
    for (int i = 0; i < 3; ++i) {
      const auto b = input[i];
      const bool visible = camera - b.z >= near;
      if (visible != (camera - a.z >= near))
        polygon[count++] = lerp(a, b, (camera - near - a.z) / (b.z - a.z));
      if (visible) polygon[count++] = b;
      a = b;
    }
    return count;
  }

  struct Vector {
    float x, y, z;
    float dot(Vector v) const { return x * v.x + y * v.y + z * v.z; }
    Vector operator-(Vector v) const { return {x - v.x, y - v.y, z - v.z}; }
    Vector operator+(Vector v) const { return {x + v.x, y + v.y, z + v.z}; }
    Vector operator*(float r) const { return {x * r, y * r, z * r}; }
    Vector unit() const { return *this * (1 / std::sqrt(std::max(1e-12f, dot(*this)))); }
  };

  struct Lighting {
    float diffuse = 0, reflectance = 0, ambient = 0, environmentBias = 0;
    static constexpr float rough = .35f, alpha = rough * rough, variance = alpha * alpha;

    void add(Vector n, Vector v, Vector l, float weight, bool directional) {
      const float nl = n.dot(l);
      if (nl <= 0) return;
      const float nv = std::max(0.f, n.dot(v));
      const Vector halfway = (v + l).unit();
      const float nh = std::max(0.f, n.dot(halfway));
      const float grazing = 1 - std::max(0.f, v.dot(halfway));
      const float fresnel = grazing * grazing * grazing * grazing * grazing;
      const float width = 1 - (1 - variance) * nh * nh;
      const float distribution = variance / (width * width + 1e-7f);
      float visibility = .25f, scatter = 1;
      if (directional) {
        const float correlation = v.dot(l) - nv * nl;
        const float reciprocal = correlation > 0 ? 1 / std::max(nl, nv) : 1;
        scatter += variance * (1 / (variance + .13f) + .5f / (variance + .33f) +
                               .45f * correlation * reciprocal / (variance + .09f));
        visibility = .5f / (nl * nv + alpha * (nl + 2 * nv * (1 - nl)) + 1e-5f);
      }
      const float specular = weight * nl * distribution * visibility;
      ambient += specular * fresnel;
      reflectance += specular * (1 - fresnel);
      diffuse += weight * nl * scatter;
    }

    static float attenuation(Vector distance) {
      const float d2 = distance.dot(distance) * 1e-6f;
      const float falloff = 1 - d2 * d2;
      return falloff * falloff * (1 + d2) * .25f;
    }

    Lighting(Vector position, Vector n) {
      auto view = (Vector{0, 0, camera} - position).unit();
      const float nv = n.dot(view);
      if (nv < 0) view = view - n * (2 * nv);

      const auto point = Vector{.1f, .3f, 2.5f} - position;
      const auto spot = Vector{.3f, 2.9f, .3f} - position;
      const auto beam = spot.unit();
      const float cone = smoothStep(160 * ae::radians, 30 * ae::radians, std::max(0.f, beam.y));
      add(n, view, {-.017452406f, .8658935f, .49992385f}, 1, true);
      add(n, view, point.unit(), 3 * attenuation(point), false);
      add(n, view, beam, 2 * attenuation(spot) * cone, false);

      // Constant environment map. The split-sum approximation depends only on the view angle.
      constexpr float env = 1.5f * 13 / 255;
      const float edge = std::min(.65f * .65f, std::exp2(-9.28f * std::abs(nv)));
      const float bias = 1.04f * (.65f * edge + .0425f - .0275f * rough);
      diffuse += env;
      reflectance += env * (1.04f - .572f * rough - bias);
      environmentBias = env * (bias + .022f * rough - .04f);
    }

    Color apply(Color color, float blend) const {
      const std::array linear{std::pow(color[0] / 255, 2.2f), std::pow(color[1] / 255, 2.2f),
                              std::pow(color[2] / 255, 2.2f)};
      // The environment BRDF attenuates its grazing term using green specular reflectance.
      const auto specular = [](float value) { return .014f + .65f * value; };
      const float base = ambient + environmentBias * std::min(1.f, 50 * specular(linear[1]));
      for (int k = 0; k < 3; ++k) {
        const float c = linear[k];
        const float light = base + reflectance * specular(c) + diffuse * .336f * c;
        const float tone = light * (1.8f * light + 1.4f) / (light * (1.8f * light + .5f) + 1.5f);
        color[k] = std::lerp(color[k], 255 * std::pow(std::max(0.f, tone), 1 / 2.2f), blend);
      }
      return color;
    }
  };

  Color material(const Sampler& image, Pixels src, const Vertex& a, const Vertex& b,
                 const Vertex& c, double progress, float da, float db, float dc, float d) const {
    const float extent = std::max(image.width, image.height);
    const auto interpolate = [&](float Vertex::*member) {
      return (da * a.*member + db * b.*member + dc * c.*member) / d;
    };
    const float atlasU = interpolate(&Vertex::u), atlasV = interpolate(&Vertex::v);
    const float u = .5f + (atlasU - .5f) * extent / image.width;
    const float v = .5f + (atlasV - .5f) * extent / image.height;
    // The bottom edge stays clamped unless the horizontal tile also wraps.
    const bool wrap = u < .01f || u > .99f || v < .01f;
    const auto color = sequence::sample(image, src, {u - std::floor(u), wrap ? v - std::floor(v) : v});
    const Vector position{interpolate(&Vertex::x), interpolate(&Vertex::y), interpolate(&Vertex::z)};
    const auto direction = [&](float Vertex::*x, float Vertex::*y, float Vertex::*z) {
      return Vector{interpolate(x), interpolate(y), interpolate(z)}.unit();
    };
    auto normal = direction(&Vertex::nx, &Vertex::ny, &Vertex::nz);
    if (normalMap_) {
      const auto tangent = direction(&Vertex::tx, &Vertex::ty, &Vertex::tz);
      const auto bitangent = direction(&Vertex::bx, &Vertex::by, &Vertex::bz);
      const auto map = sequence::sample(normalMap_->size, normalMap_->pixels, atlasU, 1 - atlasV);
      const auto detail = Vector{map[0] - 127.5f, map[1] - 127.5f, map[2] - 127.5f}.unit();
      // Normalize the 1% fabric perturbation before mixing interpolated basis vectors.
      constexpr float strength = .01f;
      const auto bump = (Vector{0, 0, 1 - strength} + detail * strength).unit();
      normal = tangent * bump.x + bitangent * bump.y + normal * bump.z;
    }
    return Lighting(position, normal).apply(color, std::min(1.f, float(2 * progress)));
  }

#ifdef QCUT_METAL_PEEL
  bool rasterMetal(const Sampler& image, Pixels src, double progress);
#endif

  void raster(const Sampler& image, Pixels src, Vertex a, Vertex b, Vertex c, double progress,
              int begin, int end) {
    const float extent = std::max(image.width, image.height);
    const float f = .5f * extent / std::tan(83.15f * ae::radians * .5f);
    const auto project = [&](Vertex v, float p, float q) {
      const float scale = f / (camera - v.z);
      return ae::MeshVertex{image.width * .5f + scale * v.x, image.height * .5f - scale * v.y, p, q};
    };
    const auto va = project(a, 0, 0), vb = project(b, 1, 0), vc = project(c, 0, 1);
    const auto shade = [&](float p, float q, std::size_t offset) {
      const float da = (1 - p - q) / (camera - a.z);
      const float db = p / (camera - b.z), dc = q / (camera - c.z);
      const float d = da + db + dc;
      auto& stored = depth_[offset / 4];
      if (d <= stored || d < 1 / (camera + 4)) return readColor(sheet_, offset);
      stored = d;
      const auto lit = material(image, src, a, b, c, progress, da, db, dc, d);
      // Depth rejects later fragments behind this one. Earlier fragments remain under translucent folds.
      return lit[3] == 255 ? lit : ae::normal(readColor(sheet_, offset), lit);
    };
    ae::rasterTriangle<ae::MeshRaster::SnappedTopLeft>(image, sheet_, va, vb, vc, shade, begin, end);
  }

  void rasterCPU(const Sampler& image, Pixels a, double p) {
    depth_.assign(sheet_.size() / 4, 0);
    ae::parallelRows<65536>(image, [&](std::size_t begin, std::size_t end) {
      for (std::size_t i = 0; i < vertices_.size(); i += 3) {
        std::array<Vertex, 4> polygon{};
        const auto count = clip(vertices_.data() + i, polygon);
        for (int j = 2; j < count; ++j)
          raster(image, a, polygon[0], polygon[j - 1], polygon[j], p, begin, end);
      }
    });
  }

 public:
  explicit Peel(ae::MediaArchive& archive) : shadowMask_(archive.readTexture()) {
    ae::checkMedia(shadowMask_.size.width == 1080 && shadowMask_.size.height == 1080 &&
                   shadowMask_.frames.size() == 1);
    if (archive.hasNextTexture()) {
      normalMap_.emplace(archive.readTexture());
      ae::checkMedia(normalMap_->size.width == 1024 && normalMap_->size.height == 1024 &&
                     normalMap_->frames.size() == 1);
    }
  }

  void render(const Sampler& image, ae::MediaArchive& archive, ae::MediaArchive::Texture& plate,
              Pixels a, Pixels b, Output out, double p) {
    ae::peelFrame(archive, plate, p, vertices_, normalMap_.has_value());
    if (normalMap_) archive.fetch(*normalMap_, 0, true);
    sheet_.assign(out.size(), 0);
#ifdef QCUT_METAL_PEEL
    if (!rasterMetal(image, a, p))
#endif
      rasterCPU(image, a, p);
    archive.fetch(shadowMask_, 0);
    shadow.draw(image, sheet_, out, mask_, temp_);
    const float unit = std::min(image.width, image.height) / 1080.f;
    const float delta = shadow.distance * unit * unit * .70710678f / image.width;
    ae::parallelPass(image, out, [&](float x, float y, std::size_t offset) {
      auto color = readColor(out, offset);
      if (sheet_[offset + 3] < 255) {
        const float u = x / image.width + delta, v = y / image.height - delta;
        const float mask = sequence::sample(shadowMask_.size, shadowMask_.pixels, {u, v})[0] / 255;
        color[3] = std::lerp(float(sheet_[offset + 3]), color[3], mask);
      }
      return ae::normal(readColor(b, offset), ae::quantize(color));
    });
  }
};

}  // namespace qcut::transitions
