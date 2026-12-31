"""Compare the sprite blur's cached axis taps with the full 2D texture sampler."""

import unittest

from cpp_probe import run_cpp_probe


PROBE = r"""
#include "sequence-gaussian.hpp"
#include <cassert>
#include <random>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

static void check(const Sampler& src, const Sampler& dst, float radius, bool across) {
  std::mt19937 rng(31);
  Frame pixels(4 * src.width * src.height), actual(4 * dst.width * dst.height);
  for (auto& value : pixels) value = static_cast<std::uint8_t>(rng());
  SequenceGaussian::spread(src, pixels, dst, actual, radius, across);

  const float dx = across ? radius / dst.width : 0, dy = across ? 0 : radius / dst.height;
  constexpr float weights[] = {.20f, .19f, .17f, .15f, .13f, .11f, .08f, .05f, .02f};
  for (std::size_t y = 0; y < dst.height; ++y) {
    for (std::size_t x = 0; x < dst.width; ++x) {
      const float u = (x + .5f) / dst.width, v = (y + .5f) / dst.height;
      Color sum{};
      float weight = weights[0];
      for (int i = 1; i <= 8; ++i) {
        for (int side : {i, -i}) {
          const auto tap = sequence::sample(src, pixels, u + side * dx, v + side * dy);
          for (int c = 0; c < 4; ++c) sum[c] = std::fma(weights[i], tap[c] / 255, sum[c]);
        }
        weight += 2 * weights[i];
      }
      const auto center = sequence::sample(src, pixels, u, v);
      for (int c = 0; c < 4; ++c) {
        const auto expected = sequence::toByte(std::fma(weights[0], center[c] / 255, sum[c]) / weight);
        assert(expected == actual[4 * (y * dst.width + x) + c]);
      }
    }
  }
}

int main() {
  for (bool across : {false, true}) {
    for (float radius : {0.f, 1.f / 512, .3125f, 1.75f, 4.21875f, 27.09f}) {
      for (Sampler size : {Sampler(1, 1), Sampler(1, 177), Sampler(97, 1), Sampler(193, 91),
                           Sampler(16384, 1), Sampler(1, 16384)}) {
        check(size, size, radius, across);
      }
      check({79, 52}, {55, 36}, radius, across);
      check({23, 25}, {23, 11}, radius, across);
    }
  }
}
"""


class SequenceGaussianTests(unittest.TestCase):
    def test_axis_taps_match_normalized_texture_rounding(self):
        run_cpp_probe(PROBE)
