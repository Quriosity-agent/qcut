"""Spin blur and wedge tracks of the grand disc, read through its public renderer without a GPU."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "lua-grand-disc.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

constexpr float degree = 3.14159265f / 180;

// Transparent clips leave nothing but the drawn wedges: no noise, rotation or shadow shows.
Frame wedges(int width, int height, double progress) {
  const Frame clear(4 * width * height);
  Frame out(clear.size());
  GrandDisc(width, height).render(clear, clear, out, progress);
  return out;
}

// At progress .422 the white wedge starts at 89.94 degrees: its hard edge points right, with
// white above and the empty picture below. The blur turns 5.288 degrees, which puts its taps
// 3.2 rows apart in this column of a wide strip. Each alpha is the share of white among the
// taps still inside the picture: all of them in most rows at height 200, half of them or fewer
// at height 60. The lens only magnifies, by 1.0157 there. Its filter and the edge filter blend
// neighbouring rows, so rows with a tap within 1.2 rows of the edge or the border are skipped.
void countsTapsInsideThePicture(int height) {
  constexpr int width = 3000, x = 2760;
  const auto out = wedges(width, height, .422);
  int checked = 0;
  for (int y = height / 2; y < height; ++y) {
    const float dx = (x + .5f - width / 2) / 1.0157f, dy = (y + .5f - height / 2) / 1.0157f;
    const float n = 35 + .375f * 5.288f * std::hypot(dx / width, dy / height);
    const float edge = std::sin(-.0612f * degree) * dx;
    float inside = 0, white = 0, gap = height;
    for (int k = 0; k <= n; ++k) {
      const float turn = k * 5.288f * degree / n;
      const float row = dy * std::cos(turn) - dx * std::sin(turn);
      gap = std::min({gap, std::abs(row - edge), std::abs(row + height / 2)});
      if (row < -height / 2) continue;
      ++inside;
      white += row < edge;
    }
    if (gap <= 1.2f) continue;
    ++checked;
    assert(std::abs(out[4 * (y * width + x) + 3] - 255 * white / inside) <= 2);
  }
  assert(checked >= height / 10);
}

// Progress 13/64 puts the white track at 11/16 of its first key, a node of the inverse-time
// search. The authored ten digits lie above it there, which opens white from 21.5 degrees;
// exact thirds tie and open it from 21.05. The blur ramps gold to white over 1.3 degrees.
void searchesWithTheAuthoredDigits() {
  constexpr int size = 512, x = size - 8;
  const auto out = wedges(size, size, 13. / 64);
  int checked = 0;
  for (int y = size / 2; y < size; ++y) {
    const float angle = std::atan2(y + .5f - size / 2, x + .5f - size / 2) / degree;
    const float share = (angle - 21.5f) / 1.3f;
    if (share < .25f || share > .75f) continue;
    ++checked;
    assert(std::abs(out[4 * (y * size + x) + 2] - (118 + 137 * share)) <= 15);
  }
  assert(checked >= 2);
}

int main(int count, char**) {
  if (count > 1) return searchesWithTheAuthoredDigits(), 0;
  for (int height : {200, 60}) countsTapsInsideThePicture(height);
}
"""


class GrandDiscTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.directory.cleanup)
        cls.binary = Path(cls.directory.name) / "disc-probe"
        # Headers next to the working directory would win over -I, so build in the empty folder.
        subprocess.run(
            [*shlex.split(os.environ.get("CXX") or "c++"), "-std=c++20", "-O2", "-Wall", "-Wextra",
             "-Werror", "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", cls.binary],
            input=PROBE, text=True, check=True, timeout=90, cwd=cls.directory.name,
        )

    def test_blur_counts_its_taps_inside_the_picture(self):
        subprocess.run([self.binary], check=True, timeout=45)

    def test_tracks_keep_the_authored_digits(self):
        subprocess.run([self.binary, "tracks"], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
