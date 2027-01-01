"""Verify the two-byte displacement carry and the Metal dispatch boundary."""

import unittest

from cpp_probe import run_metal_probe


PROBE = r"""
#include "ae-turbulence.hpp"
#import <Metal/Metal.h>
#include <cassert>

using namespace qcut::transitions;
using Field = ae::Turbulence;

int main() {
  if (@available(macOS 10.15, *)) {
    if (![MTLCreateSystemDefaultDevice() supportsFamily:MTLGPUFamilyApple1]) return 77;
  } else {
    return 77;
  }
  const Sampler plane(480, 270);
  const ae::RasterGrid grid(plane);
  Field field{1, 1.1450804471969604f, 3.5f, .25f, true, 10, false, 0, Field::Accumulation::Unit};
  std::vector<uint8_t> actual(4 * plane.width * plane.height), routed(actual.size());
  assert(!field.metalDisplacement(plane, Output(actual).subspan(1), grid));
  assert(!field.metalDisplacement(plane, actual, ae::RasterGrid(Sampler(1, 1))));
  assert(field.metalDisplacement(plane, actual, grid));
  // 125/255 and 126/0 represent the same displacement before channel interpolation.
  const auto edge = 4 * (152 * plane.width + 272);
  assert(actual[edge] == 125 && actual[edge + 1] == 255);
  field.displacement(plane, routed, Field::gradient, true);
  assert(routed == actual);
  field.offsetY = .02f;
  field.displacement(plane, routed, Field::gradient, true);
  assert(routed[edge] == 121 && routed[edge + 1] == 27);

  const Sampler portrait(270, 480);
  field.evolution = 3.04971814f;
  field.displacement(portrait, routed, Field::gradient, true);
  const auto rotated = 4 * (272 * portrait.width + 152);
  assert(routed[rotated] == 103 && routed[rotated + 1] == 220);
  assert(routed[rotated + 2] == 133 && routed[rotated + 3] == 234);

  field.accumulation = Field::Accumulation::Signed;
  assert(!field.metalDisplacement(plane, actual, grid));
}
"""


class TurbulenceMetalTests(unittest.TestCase):
    def test_native_packed_field(self):
        run_metal_probe(PROBE, implementation="ae-motion-metal.mm", feature="AE_MOTION")
