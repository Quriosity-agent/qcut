"""Camera, stacking order and cut overlap for ForwardCards."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-forward-cards.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

int main() {
  constexpr int width = 320, height = 180, pixels = width * height;
  ae::ForwardCards cards(width, height, 1. / 40);
  Frame a(pixels * 4), b(a.size()), out(a.size());
  for (int i = 0; i < pixels; ++i) {
    storeColor(a, 4 * i, {180, 20, 0, 255});
    storeColor(b, 4 * i, {0, 20, 200, 255});
  }
  auto check = [&](int tick, Color reference) {
    cards.render(a, b, out, tick / 40.);
    for (int k = 0; k < 4; ++k) {
      int sum = 0;
      for (int i = k; i < pixels * 4; i += 4) sum += out[i];
      assert(std::abs(double(sum) / pixels - reference[k]) < .25);
    }
  };
  auto at = [&](int x) { return readColor(out, (90 * width + x) * 4); };
  check(4, {74.61f, 16.428f, 9.157f, 101.915f});
  check(16, {14.048f, 5.242f, 12.808f, 31.083f});
  assert(at(160) == readColor(a, 0) && at(100) == readColor(b, 0));
  check(18, {5.945f, 6.694f, 23.43f, 30.381f});
  assert(at(160) == readColor(b, 0) && at(200) == readColor(a, 0));
  check(20, {6.594f, 8.796f, 28.618f, 34.675f});
  const Frame atCut = out;
  assert(at(100)[0] == 255 && at(100)[3] == 255);
  check(22, {7.808f, 12.015f, 49.899f, 61.491f});
  cards.render(a, b, out, .75);
  assert(out == b);
  cards.render(a, b, out, 0);
  assert(out == a);
  cards.render(a, b, out, .5);
  assert(out == atCut);
  ae::ForwardCards slower(width, height, 1. / 20);
  slower.render(a, b, out, .5);
  assert(out != atCut);
  std::fill(a.begin(), a.end(), 0);
  std::fill(b.begin(), b.end(), 0);
  cards.render(a, b, out, .4);
  assert(out == a);
}
"""


class ForwardCardTests(unittest.TestCase):
    def test_projection_depth_order_and_seek_at_cut(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "cards-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
