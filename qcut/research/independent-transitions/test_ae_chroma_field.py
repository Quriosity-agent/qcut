"""Verify the folded lens kernel against unmerged packed height samples."""

import unittest

from cpp_probe import run_cpp_probe


class ChromaFieldTests(unittest.TestCase):
    def test_packed_gaussian_preserves_fractional_taps(self):
        run_cpp_probe(r"""
#include "ae-chroma-lens.hpp"
#include <cassert>

using namespace qcut::transitions;
using ae::Shimmer;

int main() {
  const float row[]{237.5f, 2.125f, 240.875f, 15.75f, 13.25f, 0};
  const auto at = [&](int x) { return row[std::clamp(x, 0, 5)]; };
  Shimmer::PackedResiduals corrections;
  for (float step : {0.f, .0075f, .033f, .225f}) {
    const auto taps = Shimmer::weights(step, 0, 95, 28.8f, 2, &corrections);
    assert(taps == Shimmer::weights(step, 0, 95, 28.8f, 2));
    assert(taps.size() == corrections.size());
    for (int x = 0; x < 6; ++x) {
      double direct = 0, total = 0, merged = 0;
      for (int k = -95; k <= 95; ++k) {
        const double weight = k ? std::exp(-.5 * k * k / (28.8 * 28.8)) : 2;
        const float offset = std::nearbyint(k * step * 256) / 256;
        const int left = int(std::floor(offset));
        const float a = at(x + left), b = at(x + left + 1);
        const float high = std::lerp(std::floor(a), std::floor(b), offset - left);
        const float sample = std::lerp(a, b, offset - left);
        direct += weight * (sample + rgba8::filteredByte(high) - high);
        total += weight;
      }
      for (int k = 0; k < int(taps.size()); ++k) {
        const int index = x + k - int(taps.size() / 2);
        const int delta = int(at(index + 1)) - int(at(index));
        merged += taps[k] * at(index) + corrections[k][delta & 15];
      }
      assert(std::abs(direct / total - merged) < .0002);
    }
  }
}
""")


if __name__ == "__main__":
    unittest.main()
