#pragma once
#include "ae-turbulence.hpp"
#include "ae-blend.hpp"
#include "sequence-pipeline.hpp"
namespace qcut::transitions {
class SpringLight {
  using Buffer = std::vector<std::uint8_t>;
  Buffer mask, scratch;
  std::array<Buffer, 6> xbeam, ybeam;
  // The two-octave shimmer stays fixed while the beams rotate.
  static float noise(float x, float y, float aspect) {
    using T = ae::Turbulence;
    float u = std::fma(x, 1 / 1.38f, -10), v = std::fma(y, 1 / .45f, -10);
    float total = 0;
    for (int n = 0; n < 2; n++) {
      float a = u * (7.2f / std::min(aspect, 1.f)), b = v * (7.2f * std::max(aspect, 1.f));
      float i = std::floor(a), j = std::floor(b);
      float s = a - i, t = b - j;
      auto h = [&](float px, float py) {
        float gx = i + px, gy = j + py;
        float p = T::phaseSeed(gx, gy);
        auto dot = [&](float freq) {
          auto [l, m] = T::hash(gx, gy, freq, 15.434f);
          float q = l + (m + .523f);
          return (2 * T::fraction(std::fma(q, m, p)) - 1) * (s - px) +
                 (2 * T::fraction(std::fma(q, l, p)) - 1) * (t - py);
        };
        return std::lerp(dot(34.532f + .3973f), dot(34.532f + 4.412f + .3973f), p);
      };
      auto f = [](float r) { return r * r * r * (10 + r * (6 * r - 15)); };
      total += (n ? .6f : 1.f) * std::lerp(std::lerp(h(0, 0), h(1, 0), f(s)),
                                           std::lerp(h(0, 1), h(1, 1), f(s)), f(t));
      u /= .56f;
      v /= .56f;
    }
    return smoothStep(.2f, 1.f, .5f + (total / 3.2f - .06f) * 156.f);
  }
  void detect(const Sampler& big, Pixels base, Pixels a, Pixels b, const Sampler& small, float p,
              Pixels palette) {
    scratch.resize(base.size());
    float wa = smoothStep(1, .5f, p), wb = smoothStep(0, .5f, p);
    ae::parallelPass(big, scratch, [&](float, float, std::size_t i) {
      Color c = readColor(base, i);
      for (int k = 0; k < 4; ++k) c[k] = std::max({c[k], wa * a[i + k], wb * b[i + k]});
      return c;
    });
    const float dx = 4 * std::min(big.width, big.height) / 360.f;
    mask.resize(4 * small.width * small.height);
    ae::parallelPass(small, mask, [&](float x, float y, std::size_t) {
      float u = x / small.width, v = y / small.height;
      auto c = sequence::sample(big, scratch, u, v);
      auto cutoff = [](Color c, float threshold) {
        return std::clamp(
            5 * ((c[0] * c[0] + c[1] * c[1] + c[2] * c[2]) * (.333f / (255 * 255)) - threshold),
            0.f, 1.f);
      };
      float gain = cutoff(c, .68f);
      if (gain == 0) return Color{};
      for (float i : {-.021f, .021f})
        for (float j : {-.0087f, .0087f})
          gain *= 1 - cutoff(sequence::sample(big, scratch, u + i, v + j), .8f);
      if (gain == 0) return Color{};
      auto gray = [](Color c) {
        return smoothStep(.5f, 1.f, (c[0] * .299f + c[1] * .587f + c[2] * .114f) / 255);
      };
      const float center = gray(c);
      float mean = center, norm = 1;
      for (int j = 1; j <= 8; ++j) {
        float r = j * dx, weight = std::exp(-float(j * j) / 32);
        float px = u * big.width, py = v * big.height;
        for (float d : {r, -r})
          mean += weight * (gray(sequence::sampleXY(big, scratch, px + d, py)) +
                            gray(sequence::sampleXY(big, scratch, px, py + d)));
        norm += 4 * weight;
      }
      gain *= smoothStep(.1f, .2f, center - mean / norm);
      if (gain == 0) return Color{};
      gain *= noise(u, 1 - v, float(small.height) / small.width);
      c[3] *= gain * .5f;
      // Earlier packs only carry the two animations. Use a neutral tint for their highlights.
      auto col =
          palette.empty() ? Color{120, 120, 140} : sequence::sample(Sampler(564, 564), palette, u, 1 - v);
      for (int k = 0; k < 3; ++k)
        c[k] = gain * (4.65f * col[k] - (k == 2 ? 1.08f : 1.26f) * 255 - .25f * c[k]);
      return c;
    });
  }
  // The rotating pass spreads each primary by a different distance. The diagonal pass
  // accumulates linear light and rounds back to bytes between levels.
  void beam(const Sampler& hi, const Sampler& lo, float p, bool bright) {
    auto& levels = bright ? ybeam : xbeam;
    float angle = (.75f + .25f * std::sin(12 * p)) * 1.57075f;
    const float scale = std::min(lo.width, lo.height) / 360.f;
    const float shiftX = .008f * std::sin(angle), shiftY = -.008f * std::cos(angle);
    constexpr int kernel[]{20, 19, 17, 15, 13, 11, 8, 5, 2};
    static const auto linear = [] {
      std::array<float, 4081> lut{};
      for (std::size_t i = 0; i < lut.size(); ++i) lut[i] = std::pow(i / 4080.f, 2.4f);
      return lut;
    }();
    for (int j = 0; j < 6; j++) {
      const auto& sampler = j ? lo : hi;
      auto& dst = levels[j];
      dst.resize(lo.width * lo.height * 4);
      const auto& source = j ? levels[j - 1] : mask;
      int radius = std::max(8, 2 << j);
      float step = scale * (bright ? std::sin(angle) * 1.5f / 1.4f : 1.1f);
      float du = step * (j % 2 ? -1 : 1) / lo.width, dv = -step / lo.height;
      float weights[64]{};
      float total = 1;
      if (bright)
        for (int z = 1; z < radius; z++) {
          weights[z] = std::exp(-8.f * z * z / (radius * radius));
          total += 2 * weights[z];
        }
      ae::parallelPass(lo, dst, [&](float x, float y, std::size_t) {
        float u = x / lo.width, v = y / lo.height;
        auto c = sequence::sample(sampler, source, u, v);
        if (bright) {
          for (int i = 0; i < 3; i++) c[i] = linear[int(c[i] * 16 + .5f)];
          for (int z = 1; z < radius; z++) {
            float w = weights[z];
            auto plus = sequence::sample(sampler, source, u + z * du, v + z * dv);
            auto minus = sequence::sample(sampler, source, u - z * du, v - z * dv);
            for (int i = 0; i < 3; i++)
              c[i] += w * (linear[int(plus[i] * 16 + .5f)] + linear[int(minus[i] * 16 + .5f)]);
          }
          for (int k = 0; k < 3; k++) c[k] = 255 * std::pow(c[k] / total, 1.f / 2.4f);
        } else {
          for (int i = 0; i < 3; i++) {
            float sum = c[i] * 20;
            for (int z = 1; z <= 8; z++) {
              const float d = z * (1.7f - .7f * i);
              auto tap = [&](float delta) {
                return sequence::sample(sampler, source, u + shiftX + delta * du,
                                        v + shiftY + delta * dv)[i];
              };
              sum += kernel[z] * (tap(d) + tap(-d));
            }
            c[i] = sum / 200;
          }
        }
        return c;
      });
    }
  }

 public:
  void render(const Sampler& im, Output base, Pixels a, Pixels b, float p, float pulse,
              Pixels tint) {
    float amount = std::clamp(2 * pulse - .5f, 0.f, 1.f);
    if (amount == 0) return;
    Sampler half(std::max<std::size_t>(1, im.width / 2), std::max<std::size_t>(1, im.height / 2));
    Sampler lo(std::max<std::size_t>(1, im.width / 5), std::max<std::size_t>(1, im.height / 5));
    detect(im, base, a, b, half, p, tint);
    beam(half, lo, p, false);
    beam(half, lo, p, true);
    ae::parallelPass(im, base, [&](float x, float y, std::size_t i) {
      float u = x / im.width, v = y / im.height;
      auto c = readColor(base, i);
      auto h = sequence::sample(half, mask, u, v);
      for (int k = 0; k < 4; k++) c[k] += .5f * h[k] * amount;
      auto blend = [&](Color beam, float gain) {
        for (int k = 0; k < 3; k++)
          c[k] += std::min(255.f, beam[k] * gain * amount * 1.1f) * (1 - c[k] / 255);
      };
      for (int j = 1; j < 6; j += 2) {
        float d = j == 5 ? .0001f : 0;
        blend(sequence::sample(lo, xbeam[j], u + d, v - d), 5.25f);
      }
      c = ae::quantize(c);
      for (int j = 0; j < 6; j++) blend(sequence::sample(lo, ybeam[j], u, v), j < 4 ? .06f : .09f);
      return c;
    });
  }
};
}  // namespace qcut::transitions
