"""Exercise the order and timing of the diagonal halftone, edge and spectrum wipes."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-diagonal-scan.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

int main() {
  constexpr int width = 160, height = 90;
  DiagonalScan scan(width, height);
  Frame a(width * height * 4), b(a.size()), out(a.size());
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180, 20, 0, 255});
    storeColor(b, i, {0, 20, 200, 255});
  }
  scan.render(a, b, out, 0);
  assert(out == a);
  scan.render(a, b, out, .5);
  const auto cut = out;
  const auto at = [&](int x, int y) { return readColor(out, 4 * (width * y + x)); };
  assert(at(25,45) == Color({0,20,200,255}));
  assert(at(80,45)[0] >= 182 && at(80,45)[0] <= 184);
  assert(at(80,45)[1] == 0 && at(80,45)[2] == 255);
  assert(at(115,45) == Color({0,0,0,255}));
  assert(at(159,45) == Color({180,20,0,255}));
  assert(at(61,2) != at(61,87));
  scan.render(a, b, out, 1);
  assert(out == b);
  scan.render(a, b, out, .5);
  assert(out == cut);
  std::fill(b.begin(), b.end(), 255);
  scan.render(a, b, out, .5);
  assert(at(80,45) == Color({255,0,0,255}));
  for (int w : {1, 17, 81}) {
    DiagonalScan tiny(w, 1);
    Frame clear(w*4), result(w*4, 255);
    tiny.render(clear, clear, result, .45);
    assert(result == clear);
  }
}
"""


class ScanTests(unittest.TestCase):
    def test_wipe_order_color_wrap_and_seek(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "scan-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
