#pragma once

#include "ae-layers.hpp"
#include "ae-raster.hpp"
#include <optional>
#include <type_traits>
#include <vector>

namespace qcut::transitions::ae {

#ifdef QCUT_METAL_AE_MOTION
bool metalFullGaussian(const Sampler& image, Pixels src, Output dst, float radius, float amount);
#endif

class GaussianBlur {
 public:
  enum class MatteEdges { Reflect, Discard };

 private:
  struct Tap {
    float fraction, weight;
    int offset;
  };
  std::vector<Tap> taps_;
  float samples_;
  std::optional<MatteEdges> matteEdges_;
  bool directional_, glow_ = false;

 public:
  static float directionalSamples(float amount) {
    if (amount <= 10) return amount < 2.5f ? std::round(.8f * amount) : .8f * amount;
    if (amount <= 50) return (.7f * amount + 2) * .78f;
    if (amount <= 200) return (.5f * amount + 10) * .66f;
    if (amount <= 500) return (.25f * amount + 60) * .7f;
    return (.125f * amount + 100) * .8f;
  }

  static float radiusFor(const Sampler& full, float amount) {
    const auto [small, large] = std::minmax(full.width, full.height);
    return std::max(float(small), large * .5f) * amount / 1000;
  }

 private:
  static float samples(float amount) {
    if (amount <= 30) return std::max(2.f, (.5f * amount + 2) * .78f);
    if (amount <= 100) return (.5f * amount + 10) * .66f;
    return (.25f * amount + 50) * .7f;
  }

  static float noise(float x, float y, bool vertical) {
    const auto fract = [](float z) { return z - std::floor(z); };
    const float phase = vertical ? .3333f : 0.f;
    const float a = fract((x + phase) * .1031f), b = fract((y + phase) * .1031f);
    const float d = a * (b + 33.33f) + b * (a + 33.33f) + a * (a + 33.33f);
    return 2 * fract(((a + d) + (b + d)) * (a + d)) - 1;
  }

  // Extraction and curved mattes use encoded samples but differ at the frame edge.
  void convolve(Pixels src, Output dst, bool vertical, float radius, float dither = 0,
                float uvScale = 1) {
    const auto extent = int(vertical ? size.height : size.width);
    const auto stride = vertical ? int(size.width) * 4 : 4;
    // Directional weights use UV distances even when the offset is aspect-corrected.
    const bool reflect = matteEdges_ == MatteEdges::Reflect;
    const bool encoded = matteEdges_.has_value() || directional_ || glow_;
    const float falloff = directional_ && !glow_ ? 4.5f * uvScale * uvScale : 3.125f;
    taps_.clear();
    for (int i = 1; i <= samples_; ++i) {
      const float t = i / samples_;
      const float delta = dither == 0 ? std::nearbyint(t * radius * 256) / 256 : t * radius;
      taps_.push_back({delta - int(delta), std::exp(-falloff * t * t), int(delta)});
    }
    static const auto linear = [] {
      std::array<float, 256 * 16> table{};
      for (std::size_t i = 0; i < table.size(); ++i) table[i] = std::pow(i / (255.f * 16), 2.2f);
      return table;
    }();
    // Without dither a tap moves a whole run of pixels equally, so runs are added at once.
    // A dithered or lone pixel is a run of its own. Every pixel adds its taps in tap order.
    const int width = int(size.width);
    std::optional<RasterGrid> grid;
    if (dither != 0 && !taps_.empty()) grid.emplace(size);
    const auto jitterAt = [&](int x, int y) {
      if (!grid) return 0.f;
      // The bottom-up UV seed moves along the opposite row direction.
      const auto uv = grid->seed(x, y, false);
      return (vertical ? -dither : dither) * noise(uv.u * size.width, uv.v * size.height, vertical)
             * radius / samples_;
    };
    const auto draw = [&](auto pixels, auto coding) {
      constexpr int longest = decltype(pixels)::value;
      constexpr bool encodedSamples = decltype(coding)::value;
      parallelRows<16384, 4096>(size, [&](std::size_t begin, std::size_t end) {
        std::array<Color, longest> result;
        std::array<float, longest> sum;
        for (int y = int(begin); y < int(end); ++y) for (int x = 0; x < width; x += longest) {
          const int count = longest == 1 ? 1 : std::min(longest, width - x);
          std::fill_n(result.begin(), count, Color{});
          std::fill_n(sum.begin(), count, 0.f);
          // Only paired taps move. Snap their offsets after the spatial jitter.
          const float shift = jitterAt(x, y);
          const auto add = [&](int move, int sign, Tap tap, float jitter) {
            if (dither != 0) {
              const float delta = std::nearbyint((tap.fraction + sign * jitter) * 256) / 256;
              move += sign * int(std::floor(delta));
              tap.fraction = delta - std::floor(delta);
            }
            const auto address = [&](int v) {
              if (!reflect) return std::clamp(v, 0, extent - 1);
              if (v >= 0 && v < extent) return v;
              v %= 2 * extent;
              if (v < 0) v += 2 * extent;
              return std::min(v, 2 * extent - 1 - v);
            };
            const auto line = std::ptrdiff_t(vertical ? x : y * width) * 4;
            for (int i = 0, run; i < count; i += run) {
              // Next to the edge a horizontal run is one pixel long, so its address can turn.
              const int pos = (vertical ? y : x + i) + move;
              run = longest == 1 ? 1 : vertical ? count
                  : pos > 0 && pos < extent - 1 ? std::min(count - i, extent - 1 - pos) : 1;
              const float d = pos + sign * tap.fraction;
              if (!reflect && (d < -.5f || d > extent - .5f)) continue;
              const auto first = line + address(pos) * std::ptrdiff_t(stride);
              const auto next = line + address(pos + sign) * std::ptrdiff_t(stride);
              for (int k = 0; k < run; ++k) {
                for (int c = 0; c < 4; ++c) {
                  const float a = src[first + 4 * k + c], b = src[next + 4 * k + c];
                  const float raw = a + tap.fraction * (b - a);
                  const float sample = matteEdges_ == MatteEdges::Discard ? rgba8::filteredByte(raw) : raw;
                  result[i + k][c] += tap.weight *
                      (c == 3 || encodedSamples ? sample : linear[int(sample * 16 + .5f)]);
                }
                sum[i + k] += tap.weight;
              }
            }
          };
          add(0, 1, {0, 1, 0}, 0);
          for (const auto tap : taps_) {
            add(-tap.offset, -1, tap, shift);
            add(tap.offset, 1, tap, shift);
          }
          for (int i = 0; i < count; ++i) {
            auto& color = result[i];
            for (int c = 0; c < 3; ++c) {
              color[c] = encodedSamples ? color[c] / sum[i] : 255 * std::pow(color[c] / sum[i], 1 / 2.2f);
            }
            color[3] /= sum[i];
            storeColor(dst, (y * size.width + x + i) * 4, color);
          }
        }
      });
    };
    // Specialize the convolution once per pass. Encoded samples can accumulate
    // four channels together, without a per-channel gamma lookup branch.
    const auto run = [&](auto coding) {
      if (dither == 0 && width > 1) draw(std::integral_constant<int, 64>{}, coding);
      else draw(std::integral_constant<int, 1>{}, coding);
    };
    if (encoded) run(std::true_type{});
    else run(std::false_type{});
  }

  void oblique(Pixels src, Output dst, float ux, float uy, float radius, const Sampler& target) {
    struct Offset { float x, y, weight; };
    std::vector<Offset> offsets;
    for (int j = 1; j <= samples_; ++j) {
      const float t = j / samples_;
      const float w = std::exp(-4.5f * t * t * (ux * ux + uy * uy));
      for (int sign : {-1, 1}) offsets.push_back({sign * t * radius * ux * size.width,
                                                 sign * t * radius * uy * size.height, w});
    }
    parallelPass(target, dst, [&](float x, float y, std::size_t) {
      x *= float(size.width) / target.width;
      y *= float(size.height) / target.height;
      Color c = size.sampleXY(src, x, y);
      float sum = 1;
      for (auto tap : offsets) {
        const float u = x + tap.x, v = y + tap.y;
        if (u < 0 || v < 0 || u > size.width || v > size.height) continue;
        const auto s = size.sampleXY(src, u, v);
        for (int k = 0; k < 4; ++k) c[k] += s[k] * tap.weight;
        sum += tap.weight;
      }
      for (auto& channel : c) channel /= sum;
      return c;
    });
  }

  static std::size_t reduce(std::size_t dimension, float amount, bool directional) {
    if (directional) {
      // Lua truncates the product in double precision (180 * .7 maps to 125).
      const double scale = amount <= 10 ? .8 : amount <= 50 ? .7 :
                           amount <= 200 ? .5 : amount <= 500 ? .25 : .125;
      return std::max<std::size_t>(1, dimension * scale);
    }
    return std::max<std::size_t>(1, dimension / (amount <= 100 ? 2 : 4));
  }

  struct FullResolution {};
  GaussianBlur(const Sampler& full, float amount, FullResolution)
      : samples_(amount), directional_(false), size(full) {}

 public:
  const Sampler size;
  GaussianBlur(const Sampler& full, float amount, bool directional = false)
      : samples_(samples(amount)), directional_(directional),
        size(reduce(full.width, amount, directional), reduce(full.height, amount, directional)) {}

  static void fullResolution(const Sampler& image, Pixels src, Output dst,
                             float amount, std::vector<std::uint8_t>& scratch) {
    if (amount < 1) {
      std::copy(src.begin(), src.end(), dst.begin());
      return;
    }
    const float radius = radiusFor(image, amount);
#ifdef QCUT_METAL_AE_MOTION
    if (metalFullGaussian(image, src, dst, radius, amount)) return;
#endif
    scratch.resize(dst.size());
    GaussianBlur blur(image, amount, FullResolution{});
    blur.convolve(src, scratch, false, radius);
    blur.convolve(scratch, dst, true, radius);
  }

  static GaussianBlur glow(const Sampler& full, float amount) {
    GaussianBlur blur(full, amount, true);
    blur.glow_ = true;
    return blur;
  }

  static GaussianBlur matte(const Sampler& full, float amount, float quality,
                            MatteEdges edges = MatteEdges::Reflect) {
    if (!(quality >= 0 && quality <= 1)) throw std::invalid_argument("Invalid matte quality");
    GaussianBlur blur(full, amount);
    blur.samples_ *= std::pow(10.f, 2 * quality - 1);
    blur.matteEdges_ = edges;
    return blur;
  }

  void filter(const Sampler& full, Pixels src, Output dst, Output reduced, Output filtered,
            float amount, float strength, float quality, float dither, bool vertical, bool both = false,
            std::optional<float> direction = std::nullopt) {
    const float radius = radiusFor(full, amount) * strength;
    const float ratio = vertical ? float(size.height) / full.height : float(size.width) / full.width;
    samples_ = (directional_ ? directionalSamples(amount) : samples(amount)) * strength *
        (quality < .5f ? std::pow(10.f, 2 * quality - 1) : 4 * quality - 1);
    const bool snapPlate = !directional_;
    parallelPass(size, reduced, [&](float x, float y, std::size_t) {
      if (snapPlate) return samplePlate(full, src, {x / size.width, y / size.height});
      return full.sampleXY(src, x * full.width / size.width, y * full.height / size.height);
    });
    const float uvScale = radiusFor(full, 1000) / (vertical ? full.height : full.width);
    if (direction) {
      const float base = radiusFor(full, 1000);
      // A single directional pass samples the reduced texture directly into
      // the output camera. Only stacked passes need an intermediate target.
      oblique(reduced, both ? filtered : dst, base * std::cos(*direction) / full.width,
              base * std::sin(*direction) / full.height, radius / base, both ? size : full);
      if (!both) return;
    } else {
      convolve(reduced, filtered, vertical, radius * ratio, dither, uvScale);
    }
    if (both) {
      convolve(filtered, reduced, true, radius * size.height / full.height, dither);
      std::swap(filtered, reduced);
    }
    parallelPass(full, dst, [&](float x, float y, std::size_t) {
      if (snapPlate) return samplePlate(size, filtered, {x / full.width, y / full.height});
      return size.sampleXY(filtered, x * size.width / full.width, y * size.height / full.height);
    });
  }

  void apply(const Sampler& full, float amount, Output image, Output scratch) {
    const float radius = radiusFor(full, amount);
    convolve(image, scratch, false, radius * size.width / full.width);
    convolve(scratch, image, true, radius * size.height / full.height);
  }
};

}  // namespace qcut::transitions::ae
