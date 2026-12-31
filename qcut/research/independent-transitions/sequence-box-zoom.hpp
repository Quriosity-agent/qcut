#pragma once

#include "ae-archive.hpp"
#include "sequence-pipeline.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "sequence-curve.hpp"
#include "sequence-box-glow.hpp"
#include <numeric>

namespace qcut::transitions {

namespace sequence {

inline float boxPlatePixel(float position) {
  return std::floor(position * 256 + .5f) / 256;
}

// Both shutter and bokeh render to the portrait canvas. A small preview
// only reads two adjacent texels per output coordinate on each sparse axis.
inline std::vector<std::size_t> boxCanvasAxis(std::size_t source, std::size_t target) {
  std::vector<std::size_t> axis(std::min(source, 2 * target));
  if (axis.size() == source) {
    std::iota(axis.begin(), axis.end(), 0);
    return axis;
  }
  for (std::size_t i = 0; i < target; ++i) {
    const float position = (i + .5f) / target * source;
    axis[2 * i] = std::size_t(boxPlatePixel(position) - .5f);
    axis[2 * i + 1] = axis[2 * i] + 1;
  }
  return axis;
}

inline Color screenBoxPlate(Color c, Color dot, float opacity) {
  const float alpha = c[3] / 255, coverage = dot[3] / 255;
  // Screen operates on straight colors. Each input uses its own guarded
  // unpremultiply before the result is clipped to the footage alpha.
  for (int k = 0; k < 3; ++k) {
    const float base = (c[k] / 255) / (alpha + .0001f);
    const float color = (dot[k] / 255) / (coverage + .0001f);
    c[k] = sequence::toByte(alpha * (1 - (1 - base) * (1 - color * opacity * coverage)));
  }
  return c;
}

inline float boxIrisPixel(float uv, float extent) {
  // The iris taps reach less than one canvas beyond either edge.
  // Resolve texture ties before reversing the bottom-up row coordinate.
  const float phase = std::abs(uv);
  return std::nearbyint(std::min(phase, 2 - phase) * extent * 256) / 256;
}

}  // namespace sequence

class BoxZoom {
  using Texture = ae::MediaArchive::Texture;
  using Buffer = std::vector<std::uint8_t>;
  BoxGlow glow_;
  Buffer src_, small_, canvas_, soft_;
  static double curve(double p, double x, double z) { return scriptedSequenceCurve(p, {x, 0, z, 1}, 17); }
  static double envelope(double t) {
    return t <= .5 ? curve(t * 2, 1, .9999) : 1 - curve(t * 2 - 1, .0001, 0);
  }
  static void plate(const Sampler& im, Pixels bg, Output dst, const Texture& tex, double p) {
    const float w = im.width, h = im.height;
    const bool wide = w >= h * 7.f / 6;
    const float xSize = std::max(wide ? h : w, (wide ? w : h) * 9 / 16);
    const float ySize = xSize * 16 / 9;
    const float opacity = (1 - std::pow(std::abs(p * 2 - 1), 3));

    ae::parallelPass(im, dst, [&](float x, float y, std::size_t i) {
      const float u = .5f + (wide ? (h * .5f - y) : x - w * .5f) / xSize;
      const float v = .5f + (wide ? (x - w * .5f) : y - h * .5f) / ySize;
      const auto dot = sequence::sample(tex.size, tex.pixels, u, v);
      return sequence::screenBoxPlate(readColor(bg, i), dot, opacity);
    });
  }
  template<class Draw>
  void visibleCanvas(const Sampler& target, Draw draw) {
    const auto cols = sequence::boxCanvasAxis(canvas.width, target.width);
    const auto rows = sequence::boxCanvasAxis(canvas.height, target.height);
    const Sampler visible(cols.size(), rows.size());
    ae::parallelRows<16384, 4096>(visible, [&](std::size_t begin, std::size_t end) {
      for (auto row = begin; row < end; ++row) {
        const auto y = rows[row];
        for (const auto x : cols)
          storeColor(canvas_, 4 * (y * canvas.width + x), draw(x + .5f, y + .5f));
      }
    });
  }

  void pan(const Sampler& im, Pixels src, Output dst, double p) {
    struct Pose {
      float a, b;
    };
    std::array<Pose, 16> poses;
    for (int i = 0; i < int(poses.size()); ++i) {
      const double t = (p - .5 / 30 + i / 480.) * 2;
      const double scale = 1 + .35 * (p <= .5 ? curve(t, 1, .9999) : curve(t - 1, .05, 0) - 1);
      const double angle =
          3.14159265 / 18 * (p <= .5 ? curve(t, .933333324, .853333366) : curve(t - 1, .00159286, 0) - 1);
      poses[i] = {float(std::cos(angle) / scale), float(std::sin(angle) / scale)};
    }
    const float w = im.width, h = im.height;
    visibleCanvas(im, [&](float x, float y) {
      Color sum{};
      x = (x / canvas.width - .5f) * w;
      y = (y / canvas.height - .5f) * h;
      for (auto pose : poses) {
        const auto c = sequence::sample(im, src, ae::mirror(.5f + (x * pose.a + y * pose.b) / w),
                                        ae::mirror(.5f + (y * pose.a - x * pose.b) / h));
        // The shutter adds normalized taps. Scaling after the sum flips
        // half-byte decisions before the spark field samples the canvas.
        for (int k = 0; k < 4; ++k) sum[k] += c[k] / 255;
      }
      for (float& c : sum) c = sequence::toByte(c / poses.size());
      return sum;
    });
    ae::parallelPass(im, dst, [&](float x, float y, std::size_t) {
      return sequence::toBytes(sequence::sample(canvas, canvas_, x / w, y / h));
    });
  }
  const Sampler canvas{720, 1280};
  void prefilter(const Sampler& image, Pixels pixels, float strength) {
    const float radius = 15.4f * strength;
    std::array<float, 16> weights{};
    float norm = 1;
    for (int j = 1; j <= radius; ++j) {
      const float d = 3.75f * j / radius;
      weights[j] = std::exp(-.5f * d * d);
      norm += 2 * weights[j];
    }
    soft_.resize(canvas.width * canvas.height * 4);
    canvas_.resize(soft_.size());
    // Each vertical tap is a whole canvas row. Resample the strip once,
    // including its halo so out-of-range taps still clamp on the source.
    const auto taps = std::size_t(radius);
    ae::parallelRows<65536>(canvas, [&](std::size_t first, std::size_t last) {
      const auto width = canvas.width;
      const auto rows = last - first + 2 * taps;
      std::vector<Color> strip(width * rows);
      for (std::size_t row = 0; row < rows; ++row) {
        const float v = (first + row + .5f - taps) / canvas.height;
        for (std::size_t x = 0; x < width; ++x)
          strip[row * width + x] = sequence::sample(image, pixels, (x + .5f) / width, v);
      }
      for (std::size_t row = first; row < last; ++row) {
        for (std::size_t x = 0; x < width; ++x) {
          const auto i = (row - first + taps) * width + x;
          auto sum = strip[i];
          for (std::size_t j = 1; j <= taps; ++j) {
            const auto& a = strip[i - j * width];
            const auto& b = strip[i + j * width];
            for (int k = 0; k < 4; ++k) sum[k] += weights[j] * (a[k] + b[k]);
          }
          for (auto& c : sum) c /= norm;
          storeColor(soft_, 4 * (row * width + x), sequence::toBytes(sum));
        }
      }
    });
    ae::parallelPass(canvas, canvas_, [&](float x, float, std::size_t i) {
      auto sum = readColor(soft_, i);
      for (int j = 1; j <= radius; ++j) {
        auto left = readColor(soft_, i - 4 * std::min(j, int(x)));
        auto right = readColor(soft_, i + 4 * std::min(j, int(canvas.width - x)));
        for (int c = 0; c < 4; ++c) sum[c] += weights[j] * (left[c] + right[c]);
      }
      for (float& c : sum) c /= norm;
      return sequence::toBytes(sum);
    });
  }
  static std::vector<ae::UV> aperture(float r, float intensity) {
    const float step = (2 - 1.5f * intensity) * 1.3f;
    std::vector<ae::UV> taps;
    // The outline closes at the top, then returns to the origin. Its final
    // vertical segment clips the interior scan to the right half.
    if (intensity >= .3f) {
      const float n = std::max(5.f, 12 * .895f / step);
      for (int i = 0; i <= n; ++i)
        for (int j = 0; j <= n; ++j) {
          const float x = 22 * i / n - 11, y = 22 * j / n - 11;
          if (std::abs(x) + std::abs(y) <= 11 && x >= 0) taps.push_back({-x * r, y * r});
        }
    }
    std::array<ae::UV, 6> pts = {{{0, 11}, {-11, 0}, {0, -11}, {11, 0}, {0, 11}, {0, 0}}};
    for (int i = 0; i < 5; ++i) {
      const float len = std::hypot(pts[i + 1].u - pts[i].u, pts[i + 1].v - pts[i].v) / 1.5f;
      for (float j = 0; j <= len; j += step)
        taps.push_back({-std::lerp(pts[i].u, pts[i + 1].u, j / len) * r,
                        std::lerp(pts[i].v, pts[i + 1].v, j / len) * r});
    }
    return taps;
  }
  void bokeh(const Sampler& size, Buffer& pixels, float amount, float gain) {
    const float a = amount / 79, intensity = std::pow(a, .35f);
    const auto resize = [&](std::size_t n) { return std::size_t(n * (1 - .63f * intensity)); };
    const Sampler target{resize(canvas.width), resize(canvas.height)};
    const auto taps = aperture(5.25f * a, intensity);
    prefilter(size, pixels, intensity);
    small_.resize(target.width * target.height * 4);

    ae::parallelPass(target, small_, [&](float x, float y, std::size_t) {
      const float u = x / target.width;
      const float v = (target.height - y) / target.height;
      Color sum{}, weight{.4f, .4f, .4f, .4f}, peak{};
      float lum = -1;
      for (auto tap : taps) {
        const float sx = sequence::boxIrisPixel(std::fma(tap.u, 1.f / canvas.width, u), canvas.width);
        const float sy = sequence::boxIrisPixel(std::fma(-tap.v, 1.f / canvas.height, v), canvas.height);
        const auto c = sequence::texel(canvas.sampleXY(canvas_, sx, canvas.height - sy));
        const float luma = .299f * c[0] + .587f * c[1] + .114f * c[2];
        if (luma >= lum) {
          lum = luma;
          peak = c;
        }
        for (int k = 0; k < 4; ++k) {
          const float f = c[k] / 255, cube = f * f * f, w = .4f + 539.45f * cube * cube * cube;
          weight[k] += w;
          sum[k] += c[k] * w;
        }
      }
      for (int k = 0; k < 4; ++k) {
        float v = sum[k] / weight[k];
        sum[k] = std::lerp(v, peak[k], std::min(1.f, v * 2 / 255));
      }
      return sequence::toBytes(sum);
    });
    visibleCanvas(size, [&](float x, float y) {
      return sequence::toBytes(sequence::sample(target, small_, x / canvas.width, y / canvas.height));
    });
    ae::parallelPass(size, pixels, [&](float x, float y, std::size_t) {
      auto c = sequence::sample(canvas, canvas_, x / size.width, y / size.height);
      for (int k = 0; k < 3; ++k) c[k] *= gain;
      return sequence::toBytes(c);
    });
  }

 public:
  explicit BoxZoom(ae::MediaArchive& archive, double step = 0) : glow_(archive, step) {}

  void render(const Sampler& im, ae::MediaArchive& arch, Texture& tex, Pixels a, Pixels b, Output out,
              double p) {
    src_.resize(out.size());
    arch.fetch(tex, std::min(43, int(p * 43.99)));
    plate(im, p <= .5 ? a : b, src_, tex, p);
    const float ev =
        (p <= .5 ? curve(2 * p, .925779009, .9999) : 1 - curve(2 * p - 1, .0001, .282513579)) * .5;
    bokeh(im, src_, 31.8 * envelope(p), std::exp2(ev / 2.2f));
    pan(im, src_, out, p);
    glow_.render(im, arch, out, p, ev * 2);
  }
};
}  // namespace qcut::transitions
