#pragma once

#include "ae-keyframes.hpp"
#include "ae-layers.hpp"

namespace qcut::transitions {

class SplitMotion {
  enum Kind { East, West, Rise, Fall, Horizontal, Vertical, Diagonal, Unknown };

  static Kind resolve(std::string_view id) {
    constexpr std::string_view names[] = {
        "shutter-east", "shutter-west", "shutter-rise", "shutter-fall",
        "strip-horizontal", "strip-vertical", "strip-diagonal"};
    static_assert(std::size(names) == Unknown);
    for (unsigned i = 0; i < Unknown; ++i) {
      if (names[i] == id) return static_cast<Kind>(i);
    }
    return Unknown;
  }

  Sampler image_;
  AEInputs inputs_;
  Kind kind_;

  // Displacement is the parameter of the time curve, before evaluating its Y coordinate.
  static double shutter(double x, bool second) {
    double start = 0, end = 1;
    for (int bit = 0; bit < 14; ++bit) {
      const double t = (start + end) / 2;
      if (ae::cubic(0, second ? .77 : .79, second ? .07 : .17, 1, t) > x) end = t;
      else start = t;
    }
    return (start + end) / 2;
  }

  struct Tap {
    std::size_t first, second;
    float weight;
    bool incoming;
  };
  using Trail = std::array<Tap, 9>;

  void expose(Pixels a, Pixels b, Output out, double progress) const {
    const bool vertical = kind_ == Rise || kind_ == Fall;
    const bool reverse = kind_ == West || kind_ == Fall;
    const auto length = vertical ? image_.height : image_.width;
    const auto depth = vertical ? image_.width : image_.height;
    const auto step = vertical ? image_.width : 1;
    const auto stride = vertical ? 1 : image_.width;
    const auto bands = 2 + depth % 2;  // Odd sizes have one row shared by both curves.
    std::vector<Trail> taps(length * bands);
    for (std::size_t band = 0; band < bands; ++band) {
      const bool forward = reverse ? band != 1 : band != 0;
      const auto distance = [&](double p) {
        return (band == 0 ? 0 : shutter(p, false)) + (band == 1 ? 0 : shutter(p, true));
      };
      const auto d = distance(progress);
      const float shift = forward ? float(d) : 1 - float(d);
      const float velocity = float((distance(progress + .01) - d) * 100);
      for (std::size_t pos = 0; pos < length; ++pos) {
        auto& trail = taps[band * length + pos];
        for (std::size_t k = 0; k < trail.size(); ++k) {
          const float u = (pos + .5f) / length - velocity * k * .002f;
          const bool wrap = u <= shift;
          const float src = u - shift + (wrap ? 1 : 0);
          const float pixel = std::clamp(std::nearbyint(src * length * 256) / 256 - .5f,
                                         0.f, float(length - 1));
          const auto n = std::size_t(pixel);
          trail[k] = {n * step, std::min(n + 1, length - 1) * step, pixel - n, wrap == forward};
        }
      }
    }
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t) {
      const auto cross = std::size_t(vertical ? x : y);
      const auto band = 2 * cross + 1 == depth ? 2u : unsigned(2 * cross >= depth);
      const auto& trail = taps[band * length + std::size_t(vertical ? y : x)];
      Color sum{};
      for (const auto& tap : trail) {
        auto pixels = tap.incoming ? b : a;
        const auto sample = mixColor(readColor(pixels, 4 * (cross * stride + tap.first)),
                                     readColor(pixels, 4 * (cross * stride + tap.second)), tap.weight);
        for (int c = 0; c < 3; ++c) sum[c] += sample[c];
      }
      for (int c = 0; c < 3; ++c) sum[c] /= trail.size();
      sum[3] = 255;
      return sum;
    });
  }

  static double diagonalTime(double progress) {
    double x = 0, y = 0;
    for (int i = 1; i <= 20; ++i) {
      const auto u = ae::cubic(0, .55, .57, 1, i * .05);
      const auto v = ae::cubic(0, .01, .98, 1, i * .05);
      if (progress <= u) return y + (v - y) * (progress - x) / (u - x);
      x = u;
      y = v;
    }
    return 1;
  }

  void strips(Pixels a, Pixels b, Output out, double p) const {
    constexpr float straight[] = {.095357f,.135714f,.289286f,.364286f,.546429f,.710715f,.800001f,.850001f,.921429f};
    constexpr float angled[] = {.095357f,.135714f,.289286f,.364286f,.435714f,.600000f,.689286f,.739286f,.921429f};
    constexpr double power[] = {1,.60,2.45,1,1.50,2.10,1.07,1.77,.93,1.96};
    constexpr double slope[] = {1,1.20,1.45,1.70,2,1.80,1.97,1.77,1.63,1.96};
    const bool diagonal = kind_ == Diagonal;
    const auto& edges = diagonal ? angled : straight;
    const auto time = diagonal ? diagonalTime(p) : p;
    std::array<float, 10> offsets{};
    for (unsigned i = 0; i < offsets.size(); ++i) {
      offsets[i] = 1 - std::pow(1 - time, diagonal ? slope[i] : power[i]);
    }
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t) {
      const float u = x / image_.width, v = y / image_.height;
      const float key = diagonal ? (1 + u - v) * .5f : kind_ == Horizontal ? v : u;
      const auto band = std::lower_bound(std::begin(edges), std::end(edges), key) - edges;
      const float t = offsets[band];
      const auto reflect = [](float s) { return std::abs(s - 2 * std::nearbyint(s * .5f)); };
      const float pos = (kind_ == Horizontal ? u : v) + 2 * t;
      const float tx = kind_ == Vertical ? u : reflect(diagonal ? u - 2 * t : pos);
      const float ty = kind_ == Horizontal ? v : reflect(diagonal ? v - 2 * t : pos);
      const auto sample = [&](Pixels src) {
        return image_.sampleXY(src, std::nearbyint(tx * image_.width * 256) / 256,
                              std::nearbyint(ty * image_.height * 256) / 256);
      };
      if (kind_ == Horizontal && pos >= 2) return sample(b);
      if (!diagonal && pos < 1) return sample(a);
      return mixColor(sample(a), sample(b), t);
    });
  }

 public:
  static bool supports(std::string_view id) { return resolve(id) != Unknown; }

  SplitMotion(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), kind_(resolve(id)) {
    if (kind_ == Unknown) throw std::invalid_argument("Unknown strip transition");
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double p = std::round(progress * 1e6) / 1e6;
    if (kind_ < Horizontal) expose(a, b, out, p);
    else strips(a, b, out, p);
  }
};

}  // namespace qcut::transitions
