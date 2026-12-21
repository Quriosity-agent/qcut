"""Light ray compositing, angular sampling and exact seeks on synthetic frames."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-rays.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void testTransparentCut() {
  constexpr int width = 160, height = 96;
  LightRays rays(width, height);
  Frame a(width * height * 4), b(a.size()), output(a.size());
  for (int y = 0; y < height; ++y) {
    for (int x = 0; x < width; ++x) {
      const int i = (y * width + x) * 4;
      storeColor(a, i, {60, 0, 10, float((17 * x + 29 * y) % 256)});
      storeColor(b, i, {0, 70, 10, float((47 * x + 79 * y) % 256)});
    }
  }
  auto check = [&](int tick, int x, int y, Color reference) {
    rays.render(a, b, output, tick / 40.);
    const auto actual = readColor(output, 4 * (y * width + x));
    for (int k = 0; k < 4; ++k) assert(std::abs(actual[k] - reference[k]) <= 2);
  };
  // The reference cuts after 25/40. Corner pixels distinguish the full-resolution
  // directional pass from a blur rendered into an intermediate and then enlarged.
  check(25, 159, 95, {181, 132, 49, 250});
  const Frame atCut = output;
  check(26, 0, 0, {66, 148, 32, 214});
  check(12, 159, 95, {150, 106, 40, 248});
  check(34, 155, 51, {46, 110, 23, 170});
  check(39, 1, 0, {73, 124, 30, 112});
  rays.render(a, b, output, 1);
  assert(output == b);
  rays.render(a, b, output, 0);
  assert(output == a);
  rays.render(a, b, output, .625);
  assert(output == atCut);
}

void testOpaqueRays() {
  constexpr int pixels = 320 * 180;
  LightRays rays(320, 180);
  Frame a(pixels * 4), b(a.size()), output(a.size());
  for (int i = 0; i < pixels; ++i) {
    storeColor(a, i * 4, {180, 20, 0, 255});
    storeColor(b, i * 4, {0, 20, 200, 255});
  }
  auto check = [&](int tick, Color reference) {
    rays.render(a, b, output, tick / 40.);
    for (int k = 0; k < 4; ++k) {
      int sum = 0;
      for (int i = 0; i < pixels; ++i) sum += output[i * 4 + k];
      assert(std::abs(double(sum) / pixels - reference[k]) < .25);
    }
  };
  check(1, {180.607f, 20.105f, 0, 255});
  check(10, {245.537f, 31.927f, 0, 255});
  check(26, {0, 32.23f, 254.802f, 255});
  check(35, {0, 20, 200, 255});
}

int main() {
  testTransparentCut();
  testOpaqueRays();
}
"""


class LightRaysTests(unittest.TestCase):
    def test_translucent_cut_directional_pass_and_seek(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "rays-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
