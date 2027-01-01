#pragma once

#include "ae-layers.hpp"
#include "ae-raster.hpp"
#include "ae-transform.hpp"
#include "sampling-rgba8.hpp"
#include <optional>

namespace qcut::transitions::ae {

struct Turbulence {
  float amount, evolution, pitch, quality;
  bool reflect;
  float complexity = 1;
  bool pinEdges = false;
  float offsetY = 0;
  enum class Accumulation { Signed, Unit };
  Accumulation accumulation = Accumulation::Signed;

  enum class WarpOrigin { Texel, Bottom, Top };
  WarpOrigin origin = WarpOrigin::Texel;

  using Pair = std::array<float, 2>;

  static float fraction(float x) { return x - std::floor(x); }

  static Pair hash(float i, float j, float frequency, float salt) {
    // Rounding the hash's dot product differently changes the entire gradient.
    const float x = fraction(frequency * i), y = fraction(frequency * j);
    const float bias = std::fma(y, x + salt, x * (y + salt));
    return {x + bias, y + bias};
  }

  static float phaseSeed(float i, float j) {
    const auto seed = hash(i, j, 1324.518f, 22.541f);
    return fraction((seed[0] + seed[1]) * seed[1]);
  }

  static Pair gradient(float i, float j, float variant, float time) {
    const float phase = phaseSeed(i, j);
    const auto noise = [&](float tick, int axis) {
      // Adding a large time offset first rounds away low bits of the gradient seed.
      const auto g = hash(i, j, 34.532f + variant * .8031f + tick * 2, 15.434f);
      return fraction(std::fma(g[0] + (g[1] + .523f), g[axis], phase));
    };
    const float angle = time * .25f + phase, length = time * 2 + phase;
    const float a = std::floor(angle), b = std::floor(length);
    const float theta = std::lerp(noise(a, 0), 1 + noise(a + 1, 0), angle - a) * 6.28318f;
    const float r = .75f + .25f * std::lerp(noise(b, 1), noise(b + 1, 1), length - b);
    return {r * std::cos(theta), r * std::sin(theta)};
  }

  struct Cell {
    int index;
    float fraction, blend;
  };

  // Higher octaves can skip hundreds of lattice points between samples.
  // Store only the two neighbours touched by each texel on each axis.
  struct Axis {
    std::vector<int> coordinates;
    std::vector<Cell> cells;

    Axis(int length, float extent, float pitch, int octave, bool vertical, float aspect,
         float offset = 0, const RasterGrid* raster = nullptr) {
      // Recover the integer plane width before folding the two reciprocals.
      // Multiplying by inverse aspect instead moves the high octaves at HD sizes.
      const float width = std::round(length / aspect);
      constexpr float rate = 1.f / 56;
      const float scale = vertical ? width * (100 * ((1.f / length) * rate)) : 100 * rate;
      // In the dust field the final octave scale and lattice frequency multiply
      // before the coordinate. Rounding that product later moves packed byte carries.
      const bool fold = raster && octave > 0;
      const float frequency = extent * .01f;
      const int steps = fold ? octave - 1 : octave;
      const auto position = [&](int i) {
        if (!raster) {
          const float uv = vertical ? 1 - (length - i - .5f) / length : (i + .5f) / length;
          return std::fma(uv - offset, 1 / pitch, -10.f);
        }
        // A bottom-up pass centers the corrected aspect before zoom. An ULP
        // at the first octave can carry the packed low byte into the high byte.
        const float uv = vertical ? raster->rows.at(length - 1 - i)[0] : raster->columns.at(i)[0];
        const float centered = std::fma(uv - offset, aspect, -.5f) + .5f;
        return std::fma(centered, (1 / pitch) / aspect, -10.f);
      };
      for (int i = 0; i < length; ++i) {
        float p = position(i);
        for (int k = 0; k < steps; ++k) {
          const float centered = std::fma(p, aspect, -.5f);
          p = (centered + .5f) * scale;
        }
        if (fold) p = (std::fma(p, aspect, -.5f) + .5f) * (scale * frequency);
        else p *= frequency;
        const int left = int(std::floor(p));
        const float t = p - left;
        if (coordinates.empty() || coordinates.back() < left) coordinates.push_back(left);
        if (coordinates.back() == left) coordinates.push_back(left + 1);
        cells.push_back({int(coordinates.size()) - 2, t, smoothStep(0, 1, t)});
      }
    }
  };

  using Gradient = Pair (*)(float, float, float, float);

  struct Octave {
    Axis x, y;
    float weight;
    std::vector<std::array<Pair, 2>> field;

    Octave(const Sampler& plane, float pitch, float evolution, int level, float gain,
           Gradient sampleGradient = gradient, float offsetY = 0, const RasterGrid* raster = nullptr)
        : x(plane.width, 720.f * plane.width / std::min(plane.width, plane.height), pitch,
            level, false, 1, 0, raster),
          y(plane.height, 720.f * plane.height / std::min(plane.width, plane.height), pitch,
            level, true, float(plane.height) / plane.width, offsetY, raster),
          weight(gain) {
      field.resize(x.coordinates.size() * y.coordinates.size());
      auto fill = [&](std::size_t row) {
        auto* target = field.data() + row * x.coordinates.size();
        const float j = y.coordinates[row];
        for (int i : x.coordinates) {
          *target++ = {sampleGradient(i, j, 3.11f, evolution),
                       sampleGradient(i, j, 10.71f, evolution)};
        }
      };
#if defined(__APPLE__)
      if (field.size() >= 32768) {
        dispatch_apply_f(y.coordinates.size(), DISPATCH_APPLY_AUTO, &fill,
                         [](void* context, std::size_t row) {
                           (*static_cast<decltype(fill)*>(context))(row);
                         });
        return;
      }
#endif
      for (std::size_t row = 0; row < y.coordinates.size(); ++row) fill(row);
    }

    Pair sample(int column, int row) const {
      const auto u = x.cells[column], v = y.cells[row];
      const auto stride = x.coordinates.size();
      const auto* origin = &field[v.index * stride + u.index];
      Pair noise;
      for (int axis = 0; axis < 2; ++axis) {
        const auto dot = [&](int i, int j) {
          const auto& g = origin[j * stride + i][axis];
          return g[0] * (u.fraction - i) + g[1] * (v.fraction - j);
        };
        noise[axis] = std::lerp(std::lerp(dot(0, 0), dot(1, 0), u.blend),
                                std::lerp(dot(0, 1), dot(1, 1), u.blend), v.blend);
      }
      return noise;
    }
  };

#ifdef QCUT_METAL_AE_MOTION
  bool metalWarp(const Sampler& image, Pixels src, Output out, const Sampler& plane,
                 Pixels field, float scale) const;
  bool metalDisplacement(const Sampler& plane, Output out, const RasterGrid& grid) const;
#endif

  void displacement(const Sampler& plane, Output out, Gradient sampleGradient = gradient,
                    bool foldFrequency = false) const {
    if (!std::isfinite(complexity) || !std::isfinite(pitch) || pitch < .01f ||
        !std::isfinite(evolution))
      throw std::invalid_argument("Invalid turbulence field");
    const float levels = std::clamp(complexity, 1.f, 10.f);
    std::vector<Octave> octaves;
    const bool unit = accumulation == Accumulation::Unit;
    std::optional<RasterGrid> raster;
    if (foldFrequency) raster.emplace(plane);
#ifdef QCUT_METAL_AE_MOTION
    if (raster && unit && sampleGradient == gradient && metalDisplacement(plane, out, *raster)) return;
#endif
    float norm = 0, weight = 1;
    for (int i = 0; i < levels; ++i) {
      const float gain = std::min(1.f, levels - i) * (unit ? weight : std::pow(.6f, float(i)));
      weight *= .6f;
      octaves.emplace_back(plane, pitch, evolution, i, gain, sampleGradient, offsetY,
                           raster ? &*raster : nullptr);
      norm += gain;
    }
    const float reciprocal = 1 / norm;
    parallelPass(plane, out, [&](float x, float y, std::size_t) {
      Pair sum{};
      for (const auto& octave : octaves) {
        const auto n = octave.sample(int(x), int(plane.height - y));
        for (int axis = 0; axis < 2; ++axis) {
          const float value = unit ? .5f + n[axis] * .5f : n[axis];
          sum[axis] += value * octave.weight;
        }
      }
      Color pack{};
      for (int axis = 0; axis < 2; ++axis) {
        // Each displacement occupies two UNORM8 channels before upsampling.
        // Unit-range octaves round before weighting. Normalizing only once at
        // the end can carry a packed low byte into its neighbour.
        const float value = unit ? sum[axis] * reciprocal : .5f + sum[axis] / norm * .5f;
        const float encoded = value * 255;
        pack[2 * axis] = std::floor(encoded);
        pack[2 * axis + 1] = fraction(encoded) * 255;
      }
      return pack;
    });
  }

  void draw(const Sampler& image, Pixels src, Output out, std::vector<std::uint8_t>& scratch,
            bool foldFrequency = false) const {
    if (amount == 0) {
      std::copy(src.begin(), src.end(), out.begin());
      return;
    }
    const Sampler plane(std::max(1.f, image.width * quality), std::max(1.f, image.height * quality));
    scratch.resize(plane.width * plane.height * 4);
    displacement(plane, scratch, gradient, foldFrequency);
    const float scale = amount * 3 * std::min(image.width, image.height) *
                        std::clamp(pitch, .01f, 1.f);
    warp(image, src, out, plane, scratch, scale, image);
  }

  // The raster shader folds in normalized space, before the texture unit snaps
  // the sample to 1/256 texel. A mathematically equivalent fmod can miss a carry.
  static float mirrorDisplacement(float uv, float high, float low, float gain) {
    const float delta = std::fma(low / 255, 1.f / 255, high / 255 - .5f);
    return std::abs(2 * fraction(std::fma(delta, gain, uv) * .5f + .5f) - 1);
  }

  void warp(const Sampler& image, Pixels src, Output out, const Sampler& plane,
            Pixels scratch, float scale, const Sampler& source) const {
#ifdef QCUT_METAL_AE_MOTION
    if (origin != WarpOrigin::Texel && source.width == image.width && source.height == image.height &&
        metalWarp(image, src, out, plane, scratch, scale)) return;
#endif
    std::optional<RasterGrid> grid;
    if (origin != WarpOrigin::Texel && reflect && !pinEdges) grid.emplace(image);
    const float gainX = scale / image.width, gainY = scale / image.height;
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      // Keep snapped coordinates in texels. Normalising a second time can
      // flip a four-bit tie in the high byte and displace a sharp edge.
      const auto n = rgba8::sampleBytesXY(plane, scratch, x * plane.width / image.width,
                                          y * plane.height / image.height);
      if (grid) {
        const auto st = grid->seed(std::size_t(x), std::size_t(y), origin == WarpOrigin::Top);
        const float u = mirrorDisplacement(st.u, n[0], n[1], gainX);
        const float v = mirrorDisplacement(st.v, n[2], n[3], gainY);
        return quantizePlate(source.sampleXY(src, plateCoordinate(u, source.width),
                                            source.height - plateCoordinate(v, source.height)));
      }
      UV uv{(x + scale * ((n[0] + n[1] / 255) / 255 - .5f)) / image.width,
            (y - scale * ((n[2] + n[3] / 255) / 255 - .5f)) / image.height};
      if (pinEdges) {
        const float u = x / image.width, v = y / image.height;
        uv.u = std::lerp(u, uv.u, smoothStep(0, .1f, std::min(u, 1 - u)));
        uv.v = std::lerp(v, uv.v, smoothStep(0, .1f, std::min(v, 1 - v)));
      }
      if (reflect) uv = {mirror(uv.u), mirror(uv.v)};
      if (!uv.inside()) return Color{};
      auto pixel = rgba8::sampleXY(source, src, uv.u * source.width, uv.v * source.height);
      for (auto& value : pixel) value = rgba8::toByte(value);
      return pixel;
    });
  }
};

}  // namespace qcut::transitions::ae
