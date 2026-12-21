#pragma once

#include "ae-archive.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "ae-keyframes.hpp"
#include "ae-triangle.hpp"

namespace qcut::transitions {

class SequencePaper {
  using Texture = ae::MediaArchive::Texture;
  std::vector<std::uint8_t> prepared_, folded_;
  int previous_ = -1;
  using Vertex = ae::MeshVertex;
  static Vertex vertex(const Sampler& image, int index, float u, float v) {
    constexpr float scale[] = {.47f, .47f, .46f, .64f, .73f, .9f, .955f, .99f, .985f, 1};
    // Twelve boundary handles per patch, alternating x/y rows in 1/10000 units.
    constexpr int poses[] = {0, 0, 1, 2, 3, 4, 4, 5, 6, 7};
    constexpr int keys[][12] = {
        {1401, 3886, 5580, 7268, 1719, 8865, 1866, 8724, 1558, 8066, 6173, 9278},
        {2796, 2606, 2491, 2869, 4419, 3821, 6531, 6626, 7962, 8125, 7443, 8396},
        {2573, 3903, 5563, 7370, 2246, 7812, 2409, 8011, 2526, 4805, 5052, 7682},
        {3102, 3133, 2967, 3192, 4419, 4093, 6514, 6558, 7622, 7548, 7477, 7513},
        {1401, 3886, 5580, 7268, 767, 7790, 1866, 7552, 1168, 8066, 3658, 9278},
        {2796, 2606, 2491, 2869, 4565, 3870, 6531, 6528, 7205, 8125, 7150, 8396},
        {1852, 3952, 5998, 8074, 1860, 8150, 1604, 8112, 1382, 2815, 6904, 9278},
        {1839, 1772, 1890, 1688, 3566, 3746, 6347, 5923, 8258, 8336, 8251, 8396},
        {795, 3235, 6609, 8481, 683, 9026, 802, 9325, 131, 3322, 5919, 9865},
        {1415, 1517, 1142, 964, 3180, 3107, 6401, 6505, 8583, 9626, 9628, 9095},
        {299, 3366, 6434, 9468, 0, 9767, 0, 10831, 499, 3366, 6367, 9036},
        {233, 199, 299, 266, 3333, 3267, 6667, 6567, 9402, 9701, 9601, 9767},
        {96, 3109, 6667, 9904, 0, 10000, -48, 10478, 48, 3141, 6667, 9864},
        {48, 0, -159, 64, 3333, 3333, 6584, 6536, 9920, 10191, 10128, 9976},
        {0, 3333, 6667, 10000, 0, 10000, 0, 10000, 0, 3333, 6667, 10000},
        {0, 0, 0, 0, 3333, 3333, 6667, 6667, 10000, 10000, 10000, 10000},
    };
    const auto map = [](const int* k, float x, float y, bool vertical) {
      constexpr int transpose[] = {0, 4, 6, 8, 1, 9, 2, 10, 3, 5, 7, 11};
      auto q = [&](int i) { return k[vertical ? transpose[i] : i] * .0001f; };
      const float s = y * y * (3 - 2 * y);
      const float l = ae::cubic(q(0), q(4), q(6), q(8), y);
      const float r = ae::cubic(q(3), q(5), q(7), q(11), y);
      const float delta = std::lerp(l - std::lerp(q(0), q(8), s), r - std::lerp(q(3), q(11), s), x);
      return float(
          ae::cubic(l, std::lerp(q(1), q(9), s) + delta, std::lerp(q(2), q(10), s) + delta, r, x));
    };
    const float x = map(keys[2 * poses[index]], u, v, false);
    const float y = map(keys[2 * poses[index] + 1], v, u, true);
    return {image.width * ((x - .5f) * scale[index] + .5f),
            image.height * ((y - .5f) * scale[index] + .5f), u, v};
  }
  static void triangle(const Sampler& image, Pixels src, Output dst, Vertex a, Vertex b, Vertex c) {
    ae::rasterTriangle(image, dst, a, b, c, [&](float u, float v) { return image.sample(src, u, v); });
  }
  void prepare(const Sampler& image, Pixels b, int index, const Texture& tint, Pixels tone) {
    prepared_.resize(b.size());
    folded_.assign(b.size(), 0);
    ae::parallelPass(image, prepared_, [&](float x, float y, std::size_t k) {
      Color c = readColor(b, k);
      const auto t = tint.size.sample(tone, x / image.width, 1 - y / image.height);
      for (int j = 0; j < 3; ++j) c[j] *= 1 + (t[j] - t[3]) / 255;
      return c;
    });
    constexpr int n = 32;
    std::array<Vertex, n> previous, row;
    for (int y = n - 1; y >= 0; --y) {
      for (int x = 0; x < n; ++x) row[x] = vertex(image, index, x / (n - 1.f), y / (n - 1.f));
      if (y < n - 1)
        for (int x = 0; x < n - 1; ++x) {
          triangle(image, prepared_, folded_, previous[x], previous[x + 1], row[x]);
          triangle(image, prepared_, folded_, previous[x + 1], row[x + 1], row[x]);
        }
      previous = row;
    }
  }

 public:
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate,
              std::vector<Texture>& extra, Pixels a, Pixels b, Output out, double p) {
    const int i = int(p * 9.99);
    const auto mask = archive.fetch(plate, i);
    const auto shadow = archive.fetch(extra[0], i);
    const auto paper = archive.fetch(extra[2], i);
    // Incoming video is captured only on a strip key change. Outgoing video stays live.
    if (previous_ != i) {
      prepare(image, b, i, extra[1], archive.fetch(extra[1], i));
      previous_ = i;
    }
    constexpr float warp[] = {0, 0, 0, .5f, .75f, .9f, 1, 1, 1, 1};
    const float w = image.width, h = image.height;
    const float span = std::max(w, h) * std::max(.1f, 1.1f - .1f * std::max(w / h, h / w));
    const float sx = std::lerp(1 / span, 1 / w, warp[i]), sy = std::lerp(1 / span, 1 / h, warp[i]);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t k) {
      const float u = (x - w * .5f) * sx + .5f, v = (y - h * .5f) * sy + .5f;
      auto c = readColor(a, k);
      const auto t = extra[2].size.sample(paper, u, v);
      for (int j = 0; j < 3; ++j) c[j] += t[j] - c[j] * t[3] / 255;
      const float weight =
          std::max(plate.size.sample(mask, u, v)[3], plate.size.sample(mask, u + .002f, v)[3]) / 255;
      auto d = readColor(folded_, k);
      const auto sh = extra[0].size.sample(shadow, u, v);
      for (int j = 0; j < 3; ++j) d[j] *= 1 + (sh[j] / 255 - 1) * sh[3] / 255;
      return mixColor(c, d, weight);
    });
  }
};

}  // namespace qcut::transitions
