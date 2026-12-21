#pragma once
#include "ae-turbulence.hpp"

namespace qcut::transitions {
class ArcSpectrum {
  using T = ae::Turbulence;

 public:
  static T::Pair gradient(float x, float y, float variant, float seconds) {
    const auto frac = T::fraction;
    const float phase = T::phaseSeed(x, y);
    const float tick = seconds < 0 ? phase : phase + seconds;
    const float bias = seconds < 0 ? .3973f : variant < 4 ? .8031f : 3 * .8031f;
    const auto generate = [&](float frame) {
      auto [u, v] = T::hash(x, y, std::fma(frame, 4.412f, 34.532f) + bias, 15.434f);
      const float n = u + (v + .523f);
      return T::Pair{frac(std::fma(n, v, phase)), frac(std::fma(n, u, phase))};
    };
    const auto a = generate(std::floor(tick)), b = generate(std::floor(tick) + 1);
    return {2 * std::lerp(a[0], b[0], frac(tick)) - 1, 2 * std::lerp(a[1], b[1], frac(tick)) - 1};
  }

  static void quintic(T::Axis& axis) {
    for (auto& cell : axis.cells) {
      const float x = cell.fraction;
      cell.blend = x * x * x * (10 + x * (6 * x - 15));
    }
  }

 private:
  static T::Pair slope(float x, float y) { return gradient(x, y, 0, -1); }
  // Scalar noise doesn't advance in time. Reuse the overlapping integer lattice
  // across zooms, and evaluate sparse high octaves on demand.
  struct Grid {
    std::vector<T::Pair> values;
    int left = 0, top = 0, width = 0, height = 0;

    bool contains(const T::Axis& x, const T::Axis& y) const {
      return !values.empty() && left <= x.coordinates.front() && top <= y.coordinates.front() &&
             left + width > x.coordinates.back() && top + height > y.coordinates.back();
    }

    bool cover(const T::Axis& x, const T::Axis& y) {
      if (contains(x, y)) return true;
      const int w = x.coordinates.back() - x.coordinates.front() + 1;
      const int h = y.coordinates.back() - y.coordinates.front() + 1;
      constexpr int limit = 1'000'000;
      if (w > 16384 || h > 16384 || w * h > limit) return false;
      // The authored pitch changes by up to 7/6. Leave room for the next frame.
      const int padX = w / 5 + 2, padY = h / 5 + 2;
      const bool grow = (w + padX) * (h + padY) <= limit && w + padX <= 16384 && h + padY <= 16384;
      left = x.coordinates.front() - int(grow);
      top = y.coordinates.front() - int(grow);
      width = grow ? w + padX : w;
      height = grow ? h + padY : h;
      values.resize(width * height);
      ae::parallelRows<4096>(Sampler(width, height), [&](std::size_t first, std::size_t last) {
        for (int j = first; j < int(last); ++j)
          for (int i = 0; i < width; ++i) values[j * width + i] = slope(i + left, j + top);
      });
      return true;
    }
  };
  static constexpr int octaves = 10;
  std::array<Grid, octaves> grids_;
  struct Band {
    T::Axis x, y;
    const Grid* grid = nullptr;
    float weight, low, high;

    Band(const Sampler& image, float pitch, int octave, Grid& cache)
        : x(image.width, 720.f * image.width / std::min(image.width, image.height), pitch, octave, false,
            1),
          y(image.height, 720.f * image.height / std::min(image.width, image.height), pitch, octave,
            true, float(image.height) / image.width),
          weight(std::pow(.6f, octave)),
          low(0),
          high(0) {
      quintic(x);
      quintic(y);
      if (cache.cover(x, y)) {
        grid = &cache;
        for (auto& cell : x.cells) cell.index = x.coordinates[cell.index] - cache.left;
        for (auto& cell : y.cells) cell.index = y.coordinates[cell.index] - cache.top;
      }
    }
    float sample(int col, int row) const {
      const auto u = x.cells[col], v = y.cells[row];
      auto dot = [&](int a, int b) {
        const auto i = u.index + a, j = v.index + b;
        const auto g =
            grid ? grid->values[j * grid->width + i] : slope(x.coordinates[i], y.coordinates[j]);
        return g[0] * (u.fraction - a) + g[1] * (v.fraction - b);
      };
      return std::lerp(std::lerp(dot(0, 0), dot(1, 0), u.blend),
                       std::lerp(dot(0, 1), dot(1, 1), u.blend), v.blend);
    }
  };

 public:
  void draw(const Sampler& image, float pitch, float bias, Output out) {
    std::vector<Band> levels;
    levels.reserve(octaves);
    float total = 0;
    for (int i = 0; i < octaves; ++i) {
      levels.emplace_back(image, pitch, i, grids_[i]);
      total += levels.back().weight;
    }
    // The weighted distance to either lattice endpoint averages at most .5 per
    // axis under quintic interpolation. One band can therefore add at most its
    // weight. Allow rounding headroom before clipping the remaining bands.
    float remaining = .0001f;
    for (auto j = levels.rbegin(); j != levels.rend(); ++j) {
      j->low = 2 * total * (-.49952f / 16.28f - bias) - remaining;
      j->high = 2 * total * (.50048f / 16.28f - bias) + remaining;
      remaining += j->weight;
    }
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      float u = 0;
      for (const auto& band : levels) {
        u += band.weight * band.sample(int(x), int(image.height - y));
        if (u < band.low) return Color{0, 0, 0, 255};
        if (u > band.high) return Color{255, 255, 255, 255};
      }
      const float light = 255 * (.49952f + (bias + .5f * u / total) * 16.28f);
      return Color{light, light, light, 255};
    });
  }
};
}  // namespace qcut::transitions
