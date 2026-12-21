#pragma once
#include "sequence-light-blur.hpp"
namespace qcut::transitions {
class ArcEdges {
  struct Tap {
    int lo, hi;
    float amount;
    static Tap at(float point, int n, int stride) {
      const float t = std::clamp(point - .5f, 0.f, float(n - 1));
      const int j = static_cast<int>(t);
      return {j * stride, std::min(j + 1, n - 1) * stride, t - j};
    }
    float interpolate(float a, float b) const { return a + amount * (b - a); }
  };
  using Nine = std::array<Tap, 9>;
  using Pair = std::array<Tap, 2>;
  std::vector<Nine> horizontal_, vertical_;
  std::vector<Pair> edgeX_, edgeY_;
  std::vector<Tap> rows_, columns_;
  std::vector<std::uint16_t> luma_;
  static const auto& weights() {
    static const auto table = [] {
      std::array<float, 10> w{};
      for (int i = -4; i <= 4; ++i) {
        w[i + 4] = std::exp(-.5f * i * i * std::pow(15.f / 16, 2.f));
        w[9] += w[i + 4];
      }
      return w;
    }();
    return table;
  }
  void prepare(const Sampler& image, const Sampler& plane) {
    if (edgeX_.size() == image.width && edgeY_.size() == image.height &&
        horizontal_.size() == plane.width && vertical_.size() == plane.height)
      return;
    const float d = std::min(image.width, image.height) / 720.f;
    const float s = std::min(plane.width, plane.height) / 720.f;
    edgeX_.resize(image.width);
    edgeY_.resize(image.height);
    horizontal_.resize(plane.width);
    vertical_.resize(plane.height);
    rows_.resize(plane.height);
    columns_.resize(plane.width);
    for (std::size_t x = 0; x < plane.width; ++x)
      columns_[x] = Tap::at((x + .5f) * plane.width / plane.width, plane.width, 4);
    for (std::size_t i = 0; i < image.width; i++)
      edgeX_[i] = {Tap::at(i + .5f - d, image.width, 1), Tap::at(i + .5f + d, image.width, 1)};
    for (std::size_t i = 0; i < image.height; i++)
      edgeY_[i] = {Tap::at(i + .5f - d, image.height, image.width),
                   Tap::at(i + .5f + d, image.height, image.width)};
    for (std::size_t x = 0; x < plane.width; ++x)
      for (int i = -4; i <= 4; ++i)
        horizontal_[x][i + 4] = Tap::at((x + .5f) * image.width / plane.width + i * d, image.width, 4);
    for (std::size_t y = 0; y < plane.height; ++y) {
      rows_[y] = Tap::at((y + .5f) * image.height / plane.height, image.height, 4 * image.width);
      for (int i = -4; i <= 4; ++i)
        vertical_[y][i + 4] =
            Tap::at((y + .5f) * plane.height / plane.height + i * s, plane.height, 4 * plane.width);
    }
  }

 public:
  void sobel(const Sampler& image, const Sampler& plane, Pixels src, Output out) {
    prepare(image, plane);
    const float d = std::min(image.width, image.height) / 720.f;
    // Half-pixel taps preserve exact RGB sums. Other spacings need the original
    // interpolation order or a near-threshold edge can change classification.
    const bool halfSteps = std::min(image.width, image.height) % 360 == 0;
    if (halfSteps) {
      luma_.resize(image.width * image.height);
      ae::parallelRows<16384>(image, [&](std::size_t begin, std::size_t end) {
        for (std::size_t i = begin * image.width; i < end * image.width; ++i)
          luma_[i] = src[4 * i] + src[4 * i + 1] + src[4 * i + 2];
      });
    }
    ae::parallelPass(image, out, [&](float x, float y, std::size_t) {
      auto at = [&](int dx, int dy) {
        if (!halfSteps) {
          auto c = image.sampleXY(src, x + dx * d, y + dy * d);
          return (c[0] + c[1] + c[2]) * (.333f / 255);
        }
        const auto u = dx ? edgeX_[int(x)][dx > 0] : Tap{int(x), int(x), 0};
        const int base = int(y) * image.width;
        const auto v = dy ? edgeY_[int(y)][dy > 0] : Tap{base, base, 0};
        auto row = [&](int ofs) { return u.interpolate(luma_[ofs + u.lo], luma_[ofs + u.hi]); };
        return v.interpolate(row(v.lo), row(v.hi)) * (.333f / 255);
      };
      const float tl = at(-1, -1), tr = at(1, -1), bl = at(-1, 1), br = at(1, 1);
      const float fx = tl - tr + bl - br + 2 * (at(-1, 0) - at(1, 0));
      const float fy = tl + tr - bl - br + 2 * (at(0, -1) - at(0, 1));
      const float z = fx * fx + fy * fy >= 1 ? 255 : 0;
      return Color{z, z, z, 255};
    });
  }
  void soften(const Sampler& dst, Pixels input, Output output, bool horizontal) const {
    if (dst.width != horizontal_.size() || dst.height != vertical_.size())
      throw std::invalid_argument("Arc blur size differs from the edge map");
    const auto& kernel = weights();
    ae::parallelPass(dst, output, [&](float x, float y, std::size_t) {
      float total = 0;
      if (horizontal) {
        auto v = rows_[int(y)];
        auto& taps = horizontal_[int(x)];
        for (int i = 0; i < 9; ++i) {
          const auto u = taps[i];
          auto row = [&](int ofs) { return u.interpolate(input[ofs + u.lo], input[ofs + u.hi]); };
          total += sequenceLinearLight(v.interpolate(row(v.lo), row(v.hi))) * kernel[i];
        }
      } else {
        auto& taps = vertical_[int(y)];
        const auto u = columns_[int(x)];
        const auto* column = input.data() + u.lo;
        // The round trip via normalized coordinates can shift a tap on very wide frames.
        auto source = [&](int offset) {
          return u.amount == 0 ? float(column[offset])
                               : u.interpolate(column[offset], input[offset + u.hi]);
        };
        for (int i = 0; i < 9; ++i) {
          auto t = taps[i];
          total += sequenceLinearLight(t.interpolate(source(t.lo), source(t.hi))) * kernel[i];
        }
      }
      const float c = std::pow(total / kernel[9], 1 / 2.2f) * 255;
      return Color{c, c, c, 255};
    });
  }
};
}  // namespace qcut::transitions
