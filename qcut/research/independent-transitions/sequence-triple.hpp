#pragma once

#include "sequence-curve.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "rgba-sample.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions {

class TripleFlash {
  struct Pose {
    float offset, center, cosine, sine;
  };
  struct Tap {
    float u, v, mask;
  };
  struct Strip {
    float start, low, high, focus, radius, strength;
    double ease;
    bool rising;
  };
  static constexpr Strip strips[]{
      {0, 0, .34f, .166666f, 378, 37, .5407895426219, false},
      {8, .33f, .67f, .5f, 500, 100, .53004389805251, true},
      {18, .66f, 1, .8333333f, 300, 100, .53810304207259, false}};
  Sampler image_, expanded_;
  AEInputs inputs_;
  std::vector<std::uint8_t> work_, accum_;

  static double ease(double p, double out, double in) {
    return sequenceCurve(p, {out, 0, in, 1}, 17);
  }

  static Pose pose(const Strip& strip, double time, bool incoming) {
    double scroll = ease((time - strip.start) / 16, 1, 0);
    // The last path segment is held at the penultimate sample until the keyframe.
    if (time < strip.start + 16)
      scroll = std::min(scroll, incoming ? 1276.7521601 / 1280 :
                                      (strip.start == 0 ? 1077.2462025 : 1077.259635) / 1080);
    const float offset = (strip.rising ? -1 : 1) * (incoming ? (scroll - 1) * (1280. / 1080) : scroll);
    const double zoom = ease(time / 36, .33333333, (incoming ? strip.ease : .53004389805251) / 1.2);
    const float delta = incoming ? 1 - zoom : zoom;
    const float angle = 9 * delta * ae::radians;
    const float size = 1 / (1 + .2f * delta);
    float x = incoming ? 20.5779198 - 21.1558396 * zoom : 20 * zoom;
    if (incoming) {
      // Arc length is monotonic, but the strip overshoots at both ends.
      if (x > 20.28896f) x = 40.57792f - x;
      if (x < -.28896f) x = -.5779198f - x;
    }
    if (time < 36) {
      if (!incoming) x = std::min(x, 19.9713879f);
      if (incoming && zoom > 20.86688 / 21.1558396) x = std::min(x, -.0477575f);
    } else {
      x = incoming ? 0 : 20;
    }
    return {offset, x / 1080, std::cos(angle) * size, std::sin(angle) * size};
  }

  static float mirror(float u) {
    u = std::abs(u);
    if (u >= 2) u -= 2 * std::floor(u / 2);
    return std::min(u, 2 - u);
  }

  static Color over(Color a, Color b) {
    for (unsigned k = 0; k < 4; ++k) b[k] += (1 - b[3] / 255) * a[k];
    return b;
  }

  void draw(const Strip& strip, double time, bool incoming, Pixels src, bool opaque) {
    if (incoming && time + 1 <= strip.start) return;
    std::array<Pose, 25> poses;
    for (int i = 0; i <= 24; ++i) poses[i] = pose(strip, time + i / 24., incoming);
    const float EV = 3 * ease(1 - std::abs(time - strip.start - 8) / 8, 1, 2. / 3);
    const float gain = std::pow(.75f, -EV);
    const float w = image_.width, h = image_.height;
    // Keep work per pixel bounded as one dimension approaches a single pixel.
    const float shortSide = std::max(std::min(w, h), std::max(w, h) / 32);
    const float samples = shortSide * 2.5f / 1080;
    const float lo = strip.rising ? -.1f : 0, hi = strip.rising ? 1 : 1.1f;
    const float rowScale = 1.f / expanded_.height;
    const auto shade = [&](float x, float y) {
      const float u = x / w, v = (y / expanded_.height - .5f) * 1.25f;
      if (u < strip.low || u > strip.high) return Color{};
      // The rising strip is rasterized bottom-up. On its exact boundary the
      // reciprocal-height interpolation decides which side owns the sample.
      const bool openEdge = strip.rising && y * rowScale <= .9f;
      const auto inside = [&](float mask) {
        return mask >= lo && (mask < hi || (!openEdge && mask == hi));
      };
      // Skip the backing only when the entire shutter is covered by the new strip.
      if (!incoming && opaque && time >= strip.start + 16 &&
          inside(v + .5f)) return Color{};
      auto at = [&](const Pose& p) {
        const float a = x - w * (.5f + p.center), b = (v - p.offset) * h;
        return Tap{a * p.cosine + b * p.sine, b * p.cosine - a * p.sine, v - p.offset + .5f};
      };
      Tap last = at(poses[0]);
      if (incoming) {
        const auto end = at(poses[24]);
        if (std::max(last.mask, end.mask) < lo || std::min(last.mask, end.mask) > hi) return Color{};
      }
      rgba::Sample total{};
      const auto sample = [&](float u, float v) {
        const float sx = mirror(u / w + .5f);
        const float sy = mirror(v / h + .5f);
        return rgba::sampleXY(src, image_.width, image_.height,
                              std::nearbyint(sx * w * 256) / 256,
                              std::nearbyint(sy * h * 256) / 256);
      };
      int count = 0;
      const int segments = time >= 36 ? 1 : 24;
      for (int i = 1; i <= segments; ++i) {
        const Tap now = at(poses[i]);
        const float dx = now.u - last.u, dy = now.v - last.v;
        const float length2 = dx * dx + dy * dy;
        if (length2 <= samples * samples) {
          ++count;
          if (!incoming || inside(last.mask)) rgba::add(total, sample(last.u, last.v));
        } else {
          const int taps = int(std::ceil(std::sqrt(length2) / samples));
          count += taps;
          for (int j = 0; j < taps; ++j) {
            const float t = float(j) / taps;
            const float mask = last.mask + (now.mask - last.mask) * t;
            if (incoming && !inside(mask)) continue;
            rgba::add(total, sample(last.u + dx * t, last.v + dy * t));
          }
        }
        last = now;
      }
      Color sum{};
      for (int c = 0; c < 4; ++c) sum[c] = total[c] / count;
      const float factor = gain * sum[3] / (sum[3] + .0255f);
      for (int c = 0; c < 3; ++c) sum[c] *= factor;
      return sum;
    };
    const float convergence = incoming ? strip.strength * smoothStep(0, 1, 1 - std::abs(time - strip.start - 8) / 3) : 0;
    const float ratio = w / expanded_.height;
    const float warp = -171.11111f / ratio * convergence / (strip.radius * strip.radius);
    if (!warp) {
      // Only the final crop reads accum_ across rows. Keep the bilinear footprint
      // on either side and preserve the intermediate RGBA8 rounding.
      const float top = expanded_.height * .1f - 2, bottom = expanded_.height * .9f + 2;
      return ae::parallelPass(expanded_, accum_, [&](float x, float y, std::size_t i) {
        const auto back = readColor(accum_, i);
        if (y < top || y > bottom) return back;
        return over(back, ae::quantize(shade(x, y)));
      });
    }
    ae::parallelPass(expanded_, work_, [&](float x, float y, std::size_t) { return shade(x, y); });
    ae::parallelPass(expanded_, accum_, [&](float x, float y, std::size_t i) {
      const float dx = x / w - strip.focus, dy = y / expanded_.height - .5f;
      const float a = dx * std::min(1.f, ratio), b = dy * std::min(1.f, 1 / ratio);
      const float k = warp * (a * a + b * b);
      const ae::UV q{x / w + dx * k, y / expanded_.height + dy * k};
      const auto layer = q.inside() ? ae::texture(expanded_, work_, q) : Color{};
      return over(readColor(accum_, i), layer);
    });
  }

 public:
  TripleFlash(std::size_t w, std::size_t h)
      : image_(w, h), expanded_(w, std::min<std::size_t>(16384, h * 5 / 4)),
        work_(w * expanded_.height * 4), accum_(work_.size()) {}

  void render(Pixels a, Pixels b, Output out, double p) {
    if (ae::copyEndpoint(image_, a, b, out, p)) return;
    const bool opaque = inputs_.prepare(a, b);
    const double time = std::round(p * 1e6) / 1e6 * 38;
    std::fill(accum_.begin(), accum_.end(), 0);
    for (auto strip : strips) {
      draw(strip, time, false, a, opaque);
      draw(strip, time, true, b, opaque);
    }
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t) {
      return ae::texture(expanded_, accum_, {x / image_.width, .1f + .8f * y / image_.height});
    });
  }
};
}  // namespace qcut::transitions
