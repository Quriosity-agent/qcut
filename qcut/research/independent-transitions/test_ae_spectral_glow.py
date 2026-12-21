"""Synthetic regression checks for channel glow, dispersion, and layer timing."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent
PROBE = r"""
#include "strong-rays.hpp"
#include <cassert>

using namespace qcut::transitions;

int main() {
  ae::SpectralGlow glow;
  Sampler dot(1, 1);
  std::array<std::uint8_t, 4> input{255, 36, 0, 128}, pixel{};
  glow.add(dot, input, pixel, .6f, 0, 50, .2f);
  assert((pixel == std::array<std::uint8_t,4>{128,18,0,64}));
  glow.add(dot, input, pixel, .6f, 1, 0, .6f);
  assert((pixel == std::array<std::uint8_t,4>{192,27,0,144}));

  Sampler stripe(21, 1);
  std::vector<std::uint8_t> ramp(84);
  for (int k = 0; k <= 20; ++k) {
    const float level = k * 10.f;
    storeColor(ramp, 4 * k, {level, level, level, level});
  }
  const auto split = ae::channelOffset(stripe, ramp, 10.5f, .5f, 40, 1, 0);
  assert(split[0] > 110 && split[1] == 100 && split[2] < 90);
  assert(std::abs(split[3] - 100) < .01f);

  constexpr int w = 320, h = 180;
  StrongRays effect(w, h);
  std::vector<std::uint8_t> a(w * h * 4), b(a), out(a);
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180,20,0,255});
    storeColor(b, i, {0,20,200,255});
  }
  effect.render(a,b,out,0);
  assert(out == a);
  effect.render(a,b,out,.5);
  // Center samples from the flat red and blue native reference.
  auto check = [&](Color expected) {
    const auto center = readColor(out, (h / 2 * w + w / 2) * 4);
    for (int k = 0; k < 4; ++k) assert(std::abs(center[k] - expected[k]) <= 1);
  };
  check({65,18,159,224});
  auto middle = out;
  effect.render(a,b,out,.1);
  check({235,20,16,253});
  effect.render(a,b,out,.5);
  assert(out == middle);
  effect.render(a,b,out,.75);
  assert(out == b);
  b[3] = 5;
  effect.render(a,b,out,1);
  assert(out == b);
}
"""


class SpectralGlowTest(unittest.TestCase):
    def test_spectral_glow_and_two_layer_composite(self):
        compiler = shlex.split(os.environ.get("CXX", "c++"))
        with tempfile.TemporaryDirectory() as tmp:
            executable = Path(tmp) / "glow"
            subprocess.run(
                [*compiler, "-std=c++20", "-Wall", "-Wextra", "-Werror", "-O2",
                 "-I", ROOT, "-x", "c++", "-", "-o", executable],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([executable], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
