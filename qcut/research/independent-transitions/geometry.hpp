#pragma once

#include <numbers>
#include <vector>

#include "ae-inputs.hpp"
#include "ring-space.hpp"
#include "sampling.hpp"

namespace qcut::transitions {

#ifdef QCUT_METAL_RADIAL
bool renderScanMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t);
bool renderRadialMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t);
bool renderStageMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t);
bool renderIrisMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t);
#endif

class Geometry {
  enum class Kind {
    Memory,
    Heart,
    Blinds,
    Bounce,
    Reflections,
    Card,
    Fan,
    Curtain,
    Vertical,
    Album,
    Mirror,
    Doors,
    Cube,
    Kaleidoscope,
    Star,
    Scan,
    Circle,
    Iris,
    Zoom,
    Space,
    Unknown
  };
  static Kind resolve(std::string_view preset) {
    constexpr std::string_view names[] = {
        "memory-wave", "heart-mask",         "window-pane",
        "bounce-drop", "reflection-swap",    "card-flip",
        "pinwheel",    "horizontal-curtain", "vertical-curtain",
        "album-slide", "mirror-flip",        "stage-open",
        "cube-swap",   "kaleidoscope",       "star-mask",
        "radial-scan", "circle-mask",        "circle-mask-in",
        "radial-zoom", "ring-space"};
    static_assert(std::size(names) == static_cast<std::size_t>(Kind::Unknown));
    for (std::size_t i = 0; i < std::size(names); ++i) {
      if (names[i] == preset) return static_cast<Kind>(i);
    }
    return Kind::Unknown;
  }

  static constexpr float pi = std::numbers::pi_v<float>;
  static constexpr Color black{0, 0, 0, 255};
  static float square(float x) { return x * x; }
  static float cube(float x) { return x * x * x; }
  static float fract(float x) { return x - std::floor(x); }
  Sampler grid;
  Kind kind;

  struct Panel {
    Pixels pixels;
    float x, y;

    bool visible() const { return x > 0 && x < 1 && y > 0 && y < 1; }
  };

  // Project in bottom-up space so the reflection always sits under the panel.
  Color composite(Panel first, Panel second, float gap) const {
    for (auto panel : {first, second}) {
      if (panel.visible())
        return grid.sample(panel.pixels, panel.x, 1 - panel.y);
    }
    Color floor = black;
    for (auto panel : {first, second}) {
      panel.y = -gap - 1.2f * panel.y;
      if (!panel.visible()) continue;
      const auto texel = grid.sample(panel.pixels, panel.x, 1 - panel.y);
      for (unsigned c = 0; c < 3; ++c)
        floor[c] += texel[c] * (1 - panel.y) * 0.4f;
    }
    return floor;
  }

  Color panels(Pixels a, Pixels b, float u, float v, float t) const {
    const float y = 0.5f - v, r = 1 - t;
    if (kind == Kind::Reflections) {
      auto panel = [&](Pixels src, float q, float edge, float depth) {
        const float zoom = 1 + 2 * q;
        // Keep reciprocal rounding at projected panel edges.
        const float stretch = zoom * (1.f / (1 - 0.2f * q));
        return Panel{src, edge + (u - edge) * stretch,
                     0.5f + y * zoom / (1 - depth * zoom * 0.2f * q)};
      };
      const Panel left = panel(a, t, 0, u), right = panel(b, r, 1, 0.5f - u);
      return t < 0.5f ? composite(left, right, 0.02f)
                      : composite(right, left, 0.02f);
    }
    if (kind == Kind::Doors) {
      const float slit = 2 * std::abs(u - 0.5f) - t;
      if (slit > 0) {
        const float d = 1 / (1 + 0.4f * t * (1 - slit));
        const float h = d * (1 - v + 0.5f * (1 - d));
        return grid.sample(a, u + (u < 0.5f ? t : -t) * 0.5f, 1 - h);
      }
      const float z = 1 + 2 * r;
      const Panel arriving{b, 0.5f + (u - 0.5f) * z, 0.5f + y * z};
      return composite(arriving, {a, -1, -1}, 0.02f);
    }
    const float z = 1 + 0.6f * std::min(t, r);
    const float x = 0.5f + z * (u - 0.5f);
    const float first = (x - t) / r, second = x / t;
    return composite(
        {a, first, 0.5f + y * z / (1 - 0.3f * t * first)},
        {b, second, 0.5f + y * z / (1 - 0.3f * (1 - t * t) * (1 - second))},
        0.03f);
  }

  // Inverse projected scale along both axes measured from 33 evenly spaced
  // samples of a calibration card. The central sample is edge-on.
  Color card(Pixels a, Pixels b, float x, float y, float t) const {
    constexpr std::array<float, 2> scale[] = {
        {1.0000003f, 1.0000061f}, {1.0944816f, 1.0944891f},
        {1.1694560f, 1.1694539f}, {1.2360961f, 1.2360911f},
        {1.2967366f, 1.2967388f}, {1.3522863f, 1.3522833f},
        {1.4031358f, 1.4031292f}, {1.4496664f, 1.4493940f},
        {1.4926841f, 1.4911950f}, {1.5338699f, 1.5285136f},
        {1.5764675f, 1.5613274f}, {1.6265750f, 1.5896800f},
        {1.6961889f, 1.6136039f}, {1.8115874f, 1.6331394f},
        {2.0446075f, 1.6484122f}, {2.7072125f, 1.6595471f},
        {0.0000000f, 0.0000000f}, {2.7738239f, 1.6644175f},
        {2.0917887f, 1.6590623f}, {1.8522888f, 1.6503763f},
        {1.7357505f, 1.6381109f}, {1.6681854f, 1.6220332f},
        {1.6222803f, 1.6018346f}, {1.5853662f, 1.5772590f},
        {1.5507149f, 1.5480548f}, {1.5144645f, 1.5138216f},
        {1.4742383f, 1.4741631f}, {1.4284898f, 1.4285012f},
        {1.3760080f, 1.3759994f}, {1.3152836f, 1.3152749f},
        {1.2436221f, 1.2436184f}, {1.1540057f, 1.1539941f},
        {1.0944836f, 1.0944774f},
    };
    const int tick = std::min(32, int(33 * t));
    if (tick == 16) return black;
    const float blur = t < 0.3f   ? t * 0.033f
                       : t > 0.7f ? 0.02f - 0.018f * t
                                  : 0.01f;
    const auto [horizontal, vertical] = scale[tick];
    Color result = black;
    for (int i = 1; i <= 9; ++i) {
      const float u = 0.5f + x * (horizontal + (tick < 16 ? -blur : blur) * i);
      const float v = 0.5f + y * (vertical - blur * i);
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const auto pixel = grid.sample(tick < 16 ? a : b, u, v);
      for (unsigned c = 0; c < 3; ++c) result[c] += pixel[c] / 9;
    }
    return result;
  }

  Color zoom(Pixels a, Pixels b, float u, float v, float t) const {
    const float amount = 0.4f * square(std::sin(t * pi));
    const float cover = std::exp2(-20 * std::abs(t - 0.5f)) * 0.5f;
    const float jitter = fract(std::sin(u * grid.width * 12.9898f +
                                        v * grid.height * 78.233f + 75.8591f) *
                               43758.5453f);
    Color sum{};
    float weights = 0;
    for (unsigned tap = 0; tap <= 40; ++tap) {
      const float s = (tap + jitter) * 0.025f;
      const float weight = s * (1 - s);
      const float x = u + (0.25f + 0.5f * t - u) * s * amount;
      const float y = v + (0.5f - v) * s * amount;
      auto color = mixColor(grid.sample(a, x, y), grid.sample(b, x, y),
                            t < 0.5f ? cover : 1 - cover);
      for (unsigned c = 0; c < 3; ++c) sum[c] += weight * color[c];
      weights += weight;
    }
    for (unsigned c = 0; c < 3; ++c) sum[c] /= weights;
    sum[3] = 255;
    return sum;
  }

  // A Metal UV ramp shows 32-pixel tile origins and round-towards-zero
  // interpolation inside the tile. Only hard masks need this precision.
  static float maskCoordinate(std::size_t index, std::size_t length,
                              bool flipped = false) {
    const auto tile = index - index % 32;
    const float base =
        static_cast<float>(double(flipped ? length - tile : tile) / length);
    const float slope = (flipped ? -1.f : 1.f) / length;
    const double uv = base + (index - tile + .5) * slope;
    const float value = static_cast<float>(uv);
    return value > uv ? std::nextafter(value, 0.f) : value;
  }

  void renderScan(Pixels a, Pixels b, Output out, float progress) const {
#ifdef QCUT_METAL_RADIAL
    if (renderScanMetal(grid, a, b, out, progress)) return;
#endif
    const auto center = grid.width / 2;
    const float w = grid.width, h = grid.height;
    const float degrees = 360.f * progress;
    std::vector<float> columns(grid.width);
    for (std::size_t x = 0; x < grid.width; ++x)
      columns[x] = std::fma(maskCoordinate(x, grid.width), w, -.5f * w);

    for (std::size_t y = 0; y < grid.height; ++y) {
      const float dy = std::fma(maskCoordinate(y, grid.height), h, -.5f * h);
      const auto reveal = [&](std::size_t x) {
        const float dx = columns[x], norm = dx * dx + dy * dy;
        if (norm == 0) return false;
        const float invLength = static_cast<float>(1. / std::sqrt(double(norm)));
        const float cosine = (-dy * (h * .5f)) * ((2.f / h) * invLength);
        const float angle =
            static_cast<float>(std::acos(std::clamp(double(cosine), -1., 1.)) *
                               (180 / std::numbers::pi));
        return (dx > 0 ? 360.f - angle : angle) < degrees;
      };
      const auto copy = [&](bool incoming, std::size_t start, std::size_t end) {
        const auto input = incoming ? b : a;
        if (start == end || input.data() == out.data()) return;
        const auto index = 4 * (y * grid.width + start);
        std::copy_n(input.data() + index, 4 * (end - start), out.data() + index);
      };
      // On either side of the vertical axis, a scanline crosses the
      // rotating ray at most once. The origin itself has no angle.
      const auto span = [&](std::size_t start, std::size_t end) {
        if (start == end) return;
        const bool first = reveal(start);
        if (first == reveal(end - 1)) return copy(first, start, end);
        std::size_t lo = start + 1, hi = end - 1;
        while (lo < hi) {
          const auto mid = (lo + hi) / 2;
          if (reveal(mid) == first)
            lo = mid + 1;
          else
            hi = mid;
        }
        copy(first, start, lo);
        copy(!first, lo, end);
      };
      span(0, center);
      copy(reveal(center), center, center + 1);
      span(center + 1, grid.width);
    }
  }


  Color pixel(Pixels a, Pixels b, float u, float v, std::size_t offset,
              float t) const {
    const float x = u - 0.5f, y = v - 0.5f, r = 1 - t;
    auto mask = [&](bool reveal) { return readColor(reveal ? b : a, offset); };
    switch (kind) {
      case Kind::Memory: {
        auto wave = [&](float phase) {
          return v - 0.03f * phase * std::cos(10 * (u + phase));
        };
        return mixColor(grid.sample(a, u, wave(t)), grid.sample(b, u, wave(r)),
                        t);
      }
      case Kind::Heart: {
        const float dx = x / (1.6f * t), dy = (0.6f - v) / (1.6f * t);
        return mask(cube(square(dx) + square(dy) - 0.3f) <=
                    square(dx) * cube(dy));
      }
      case Kind::Blinds:
        return mask(fract(10 * u) >= smoothStep(-0.5f, 0, u - 1.5f * t));
      case Kind::Bounce: {
        const float height =
            std::abs(std::cos(t * 3 * pi)) * (1 - std::sin(t * pi * 0.5f));
        const float gap = 1 - height - v;
        if (gap <= 0) return grid.sample(a, u, -gap);
        return mask(true);
      }
      case Kind::Fan:
        return mask(fract((std::atan2(y, x) + 2 * t) / (3.1415f / 4)) *
                        (3.1415f / 4) <
                    t);
      case Kind::Curtain:
        return mask(std::abs(x) < t);
      case Kind::Vertical: {
        const float row =
            maskCoordinate(offset / 4 / grid.width, grid.height, true);
        return mask(row > .5f - t && row < .5f + t);
      }
      case Kind::Album: {
        const float shift = 1 - square(square(r)) * r;
        const float strip = 1 - shift * 1.1f;
        if (u > strip && u < strip + 0.1f) return black;
        return grid.sample(u + shift > 1 ? b : a, fract(u + shift), v);
      }
      case Kind::Mirror: {
        const float s = 2 * std::min(t, r);
        const float size = 1.00001f - s * (0.165f + s * (0.24f + s * 0.595f));
        const float q = x / size + 0.5f;
        return q < 0 || q > 1 ? black : grid.sample(t < 0.5f ? a : b, q, v);
      }
      case Kind::Card:
        return card(a, b, x, y, t);
      case Kind::Reflections:
      case Kind::Doors:
      case Kind::Cube:
        return panels(a, b, u, v, t);
      case Kind::Kaleidoscope: {
        const float lobes = std::sin(15 * (std::atan2(y, x) + pi));
        const float peak =
            lobes < 0.5f ? 2 * square(lobes) : 1 - 2 * square(1 - lobes);
        const float s = smoothStep(0, 1, t);
        const float phase =
            t + peak * (0.02f + 0.07f * s) * std::sin(t * (40 - 10 * s));
        const float dist = std::sqrt(x * x + y * y);
        const float gap = phase - dist;
        if (gap >= 0.005f && gap <= 0.01f)
          return mixColor(mask(false), black, 0.75f);
        const float w = gap >= -0.005f && gap < 0.005f
                            ? -1
                            : smoothStep(-0.03f, 0, gap - 0.03f * dist);
        return mixColor(mask(false), mask(true), w);
      }
      case Kind::Star: {
        const float rays = std::cos(5 * (std::atan2(-y, x) - pi * 0.5f));
        return mask(x * x + y * y <= square(t * (1 + 0.25f * rays)));
      }
      case Kind::Circle:
      case Kind::Iris: {
        const float dx = x * grid.width, dy = y * grid.height;
        const float rad = kind == Kind::Circle ? t : r;
        const float limit =
            0.25f * square(rad) * (square(grid.width) + square(grid.height));
        return mask((dx * dx + dy * dy < limit) == (kind == Kind::Circle));
      }
      case Kind::Zoom:
        return zoom(a, b, u, v, t);
      case Kind::Scan:
      case Kind::Space:
      case Kind::Unknown:
        throw std::logic_error("Unknown geometry transition");
    }
    throw std::logic_error("Invalid geometry effect");
  }

 public:
  static bool supports(std::string_view preset) {
    return resolve(preset) != Kind::Unknown;
  }
  Geometry(std::size_t width, std::size_t height, std::string_view preset)
      : grid(width, height), kind(resolve(preset)) {
    if (kind == Kind::Unknown)
      throw std::invalid_argument("Unknown geometry preset");
  }
  void render(Pixels a, Pixels b, Output out, double progress) const {
    grid.validate(a, b, out, progress);
    const float t = timeProgress(progress);
    if (t <= 0 || t >= 1) {
      const auto src = t <= 0 ? a : b;
      std::copy(src.begin(), src.end(), out.begin());
      return;
    }
    if (kind == Kind::Scan) return renderScan(a, b, out, t);
    if (kind == Kind::Space) return RingSpace(grid).render(a, b, out, t);
    AEInputs inputs;
    if (kind == Kind::Doors) inputs.prepare(a, b);
#ifdef QCUT_METAL_RADIAL
    if (kind == Kind::Doors && renderStageMetal(grid, a, b, out, t)) return;
    if (kind == Kind::Zoom && renderRadialMetal(grid, a, b, out, t)) return;
    if (kind == Kind::Iris && renderIrisMetal(grid, a, b, out, t)) return;
#endif
    for (std::size_t y = 0; y < grid.height; ++y) {
      const float v = (y + 0.5f) / grid.height;
      for (std::size_t x = 0; x < grid.width; ++x) {
        const float u = (x + 0.5f) / grid.width;
        const auto offset = 4 * (y * grid.width + x);
        storeColor(out, offset, pixel(a, b, u, v, offset, t));
      }
    }
  }
};

}  // namespace qcut::transitions
