"""Exercise both byte-blend paths used by camera prism glow."""

import unittest

from cpp_probe import run_cpp_probe


class CameraPrismTests(unittest.TestCase):
    def test_lookup_and_direct_glow_agree_on_rectangular_crops(self):
        run_cpp_probe(r"""
#include "camera-prism.hpp"
#include <cassert>
#include <random>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

int main() {
  constexpr int width = 257, height = 257;
  std::mt19937 random(239);
  Frame input(4 * width * height), temp(input.size());
  for (auto& value : input) value = static_cast<std::uint8_t>(random());
  for (const float glow : {.5f, .61f, .72f, 1.f}) {
    Frame full = input;
    camera::prismGlow({width, height}, full, temp, glow);
    // These crops fall below the LUT threshold. Exclude the outer blur footprint.
    for (const auto& [w, h] : {std::pair{253, height}, std::pair{width, 253}}) {
      Frame crop(4 * w * h), scratch(crop.size());
      for (int y = 0; y < h; ++y)
        std::copy_n(input.begin() + 4 * y * width, 4 * w, crop.begin() + 4 * y * w);
      camera::prismGlow(Sampler(w, h), crop, scratch, glow);
      for (int y = 0; y < h - 6; ++y)
        for (int x = 0; x < w - 6; ++x)
          for (int c = 0; c < 4; ++c)
            assert(crop[4 * (y * w + x) + c] == full[4 * (y * width + x) + c]);
    }
  }
}
""")
