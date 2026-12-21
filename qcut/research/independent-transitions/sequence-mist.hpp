#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "sequence-curve.hpp"
#include "ae-layers.hpp"
#include <numbers>

namespace qcut::transitions {

class SequenceMist {
  using Texture = ae::MediaArchive::Texture;
  std::vector<std::uint8_t> history_;

  // Both 3D layers have zero shutter intensity. All 50 rays intersect
  // the same plane, so one inverse projection gives their mean.
  struct Pose {
    float dx, cosine, skew;
    Pose(float x, float angle) : dx(x / 540 - 1) {
      angle *= std::numbers::pi_v<float> / 180;
      cosine = std::cos(angle);
      skew = std::sin(angle) * std::tan(19.8f * std::numbers::pi_v<float> / 180);
    }
    Color sample(const Sampler& image, Pixels src, float u, float v) const {
      float x = 2 * u - 1;
      float a = (x - dx) / (cosine + skew * x);
      float b = (2 * v - 1) * (1 - a * skew);
      const auto reflect = [](float q) { return 1 - std::abs(1 - std::abs(.5f + q * .5f)); };
      const auto snap = [](float v) { return std::nearbyint(v * 256) / 256; };
      const bool hit = std::abs(a) <= 2 && std::abs(b) <= 2;
      auto c =
          hit ? image.sampleXY(src, snap(reflect(a) * image.width), snap(reflect(b) * image.height))
              : readColor(src, 0);
      for (int i = 0; i < 3; ++i) c[i] = std::min(c[3], 255 * c[i] / (c[3] + .0255f));
      return ae::quantize(c);
    }
  };

 public:
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate,
              std::vector<Texture>& extra, Pixels a, Pixels b, Output out, double p) {
    history_.resize(b.size());
    const int f = std::min(51, int(52 * p));
    const auto mask = archive.fetch(plate, f), snow = archive.fetch(extra[1], f);
    const auto light = archive.fetch(extra[0], p > 34. / 56 ? 0 : int(30 * p));
    const double t = (p + 2. / 52) * 64;
    const float x =
        t < 42 ? 510 * scriptedSequenceCurve((t - 15) / 27, {.153684831, .086820168, .312854174, .828755762})
               : 510 + 30 * scriptedSequenceCurve((t - 42) / 22, {.291704624, 1.006973883, .585831036, 1});
    const Pose front(540 + 540 * scriptedSequenceCurve((t - 18) / 46, {.166667, .166667, .833333, .833333}),
                     -32 * scriptedSequenceCurve((t - 18) / 46, {.418043367, 0, .746867197, .756930094}));
    const Pose back(x, 38 * (1 - scriptedSequenceCurve((t - 15) / 49, {.28092616, 0, .419433026, 1})));
    const float w = image.width, h = image.height;
    const float sx = w <= h ? w / h : w / (h + w * .5f), sy = w <= h ? 1 : h / (h + w * .5f);
    ae::parallelPass(image, out, [&](float px, float py, std::size_t k) {
      float u = px / w, v = py / h, ax = u * sx, ay = .5f + (v - .5f) * sy;
      float alpha = plate.size.sample(mask, ax, ay)[0] / 255;
      // The incoming target keeps its previous contents between draws.
      auto layer = ae::quantize(ae::normal(readColor(history_, k), back.sample(image, b, u, v)));
      storeColor(history_, k, layer);
      auto c = mixColor(front.sample(image, a, u, v), layer, alpha);
      auto add = extra[0].size.sample(light, ax, ay);
      auto mist = extra[1].size.sample(snow, ax, ay);
      for (int i = 0; i < 3; ++i) c[i] += (c[3] - c[i]) * mist[i] / 255 + add[i];
      c[3] += add[3];
      return c;
    });
  }
};
}  // namespace qcut::transitions
