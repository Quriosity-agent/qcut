#pragma once

#include "ae-keyframes.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include <numbers>

namespace qcut::transitions::spin {

struct Similarity {
  float cosine, sine, x, y;
};

struct Exposure {
  float width, height, arc, units;
  std::array<Similarity, 64> taps;
};

// These clips use absolute control points and a 17-step inverse, finer than
// the normalized time solver used by Lumi clips.
inline double sample(double time, const std::array<double, 4>& x, const std::array<double, 4>& y) {
  if (time <= x.front()) return y.front();
  if (time >= x.back()) return y.back();
  double low = 0, high = 1;
  for (int i = 0; i < 17; ++i) {
    const auto t = (low + high) * .5;
    if (ae::cubic(x[0], x[1], x[2], x[3], t) > time) high = t;
    else low = t;
  }
  return ae::cubic(y[0], y[1], y[2], y[3], (low + high) * .5);
}

inline Similarity transform(double time, bool outgoing, bool clockwise, double w, double h) {
  const double sign = clockwise ? 1 : -1;
  double offset, scale, rotation;
  if (outgoing) {
    const double start = clockwise ? .4 : .6;
    const std::array<double, 4> keys{start, start + 1.12, start + 1.119888, start + 1.12};
    offset = sample(time, keys, {0, 0, 25, 25});
    scale = sample(time, keys, {100, 100.000005, 50.000822, 50});
    rotation = sample(time, {.4, 1.88, .76061715126, 1.88},
                      {0, .00001616, sign * 94 - .0000209, sign * 94});
  } else {
    constexpr std::array<double, 4> keys{1.32, 1.32014, 1.32, 2.72};
    offset = sample(time, keys, {-25, -25, -.0000247, 0});
    // The last spatial interval holds the penultimate position until the final key.
    if (time < 2.72) offset = std::min(offset, -.063434372651);
    scale = sample(time, keys, {38, 38, 99.99999632, 100});
    rotation = sample(time, {1.32, 1.3558253649, 1.32, 2.72},
                      {-sign * 97.8, -sign * 97.8 + .00000031, .0261514363, 0});
  }
  const double radians = rotation * std::numbers::pi / 180;
  const double c = 100 * std::cos(radians) / scale, s = 100 * std::sin(radians) / scale;
  const double x = w * (1 + offset / 850), y = h * (1 + offset / 850);
  return {float(c), float(s), float(w * .5 - x*c + y*s), float(h * .5 - x*s - y*c)};
}

inline Exposure exposure(const Sampler& image, double elapsed, bool clockwise) {
  const double units = 850. / std::min(image.width, image.height);
  const double w = image.width * units, h = image.height * units;
  const double peak = clockwise ? 20 : 10;
  const double angle = elapsed < 1.32
      ? sample(elapsed, {.56, 1.32, 1.273892485, 1.32}, {0, 1e-6, peak - .00000032, peak})
      : sample(elapsed, {1.32, 1.48563207, 1.32, 2.56}, {peak, peak - .00000171, .0000074, 0});
  Exposure result{float(w), float(h), float(angle * std::numbers::pi / 360), float(units), {}};
  for (unsigned i = 0; i < result.taps.size(); ++i) {
    const double offset = i / (25. * result.taps.size());
    result.taps[i] = transform(elapsed + offset, elapsed < 1.32, clockwise, w, h);
  }
  return result;
}

// Only the swept center crop of the 2x design canvas can contribute. The angular
// sampler steps once past the nominal arc and also needs a bilinear border.
inline Sampler extent(const Sampler& image, bool clockwise) {
  const double arc = (clockwise ? 10. : 5.) * std::numbers::pi / 180;
  const auto axis = [&](std::size_t size, std::size_t other) {
    const auto margin = std::size_t(std::ceil((other + 1) * arc + 2));
    return std::min(2 * size, size + size % 2 + 2 * margin);
  };
  return {axis(image.width, image.height), axis(image.height, image.width)};
}

#ifdef QCUT_METAL_SPIN_BLUR
bool renderMetal(const Sampler& image, const Sampler& canvas, Pixels src, Output out,
                 const Exposure& p);
#endif

}  // namespace qcut::transitions::spin

namespace qcut::transitions {
class SpinBlur {
  const Sampler image_, canvas_;
  bool clockwise_;
  AEInputs inputs_;
  std::vector<std::uint8_t> motion_;

  Color shutter(Pixels src, float x, float y, const spin::Exposure& p) const {
    const float u = p.width + (x - canvas_.width * .5f) * p.units;
    const float v = p.height - (y - canvas_.height * .5f) * p.units;
    Color sum{};
    for (const auto& m : p.taps) {
      auto wrap = [](float d) {
        const float t = ae::mirror(d);
        return t == 1 ? 0.f : t;
      };
      const float s = wrap((m.cosine * u - m.sine * v + m.x) / p.width);
      const float t = wrap((m.sine * u + m.cosine * v + m.y) / p.height);
      auto tap = ae::texture(image_, src, {s, 1 - t});
      for (unsigned k = 0; k < 4; ++k) sum[k] += tap[k];
    }
    for (auto& v : sum) v /= p.taps.size();
    return sum;
  }

  Color sweep(float x, float y, const spin::Exposure& p) const {
    auto sample = [&](float dx, float dy) {
      return ae::texture(canvas_, motion_, {.5f + dx / canvas_.width, .5f + dy / canvas_.height});
    };
    Color sum = sample(x, y);
    if (p.arc <= 0) return sum;
    const float steps = std::ceil(p.arc * std::hypot(x, y) * p.units / 5);
    const float delta = p.arc / (steps + .1f);
    const int count = int(std::min(1000.f, steps + 1));
    for (int i = 1; i <= count; ++i) {
      const float c = std::cos(delta * i), s = std::sin(delta * i);
      const auto a = sample(c*x - s*y, s*x + c*y), b = sample(c*x + s*y, c*y - s*x);
      for (unsigned k = 0; k < 4; ++k) sum[k] += a[k] + b[k];
    }
    for (auto& c : sum) c = std::nearbyint(c / (1 + 2 * count));
    return sum;
  }

  void renderCPU(Pixels src, Output out, const spin::Exposure& p) {
    motion_.resize(4 * canvas_.width * canvas_.height);
    ae::parallelPass(canvas_, motion_, [&](float x, float y, std::size_t) {
      return shutter(src, x, y, p);
    });
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t) {
      const int nx = 1 + image_.width % 2, ny = 1 + image_.height % 2;
      Color sum{};
      for (int i = 0; i < nx; ++i) {
        for (int j = 0; j < ny; ++j) {
          auto tap = sweep(x + i - (image_.width + nx - 1) * .5f,
                           y + j - (image_.height + ny - 1) * .5f, p);
          for (unsigned k = 0; k < 4; ++k) sum[k] += tap[k];
        }
      }
      for (auto& v : sum) v /= nx * ny;
      return sum;
    });
  }

 public:
  static bool supports(std::string_view id) {
    return id == "spin-ccw-ii" || id == "spin-cw-ii";
  }

  SpinBlur(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), canvas_(spin::extent(image_, id == "spin-cw-ii")),
        clockwise_(id == "spin-cw-ii") {
    if (!supports(id)) throw std::invalid_argument("Unknown spin blur");
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double elapsed = .4 + 2.32 * timeProgress(progress);
    const auto p = spin::exposure(image_, elapsed, clockwise_);
    Pixels src = elapsed < 1.32 ? a : b;
#ifdef QCUT_METAL_SPIN_BLUR
    if (spin::renderMetal(image_, canvas_, src, out, p)) return;
#endif
    renderCPU(src, out, p);
  }
};
}  // namespace qcut::transitions
