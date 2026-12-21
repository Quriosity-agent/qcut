"""Ordered strip overlaps and distinct white and reveal clocks."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "flash-strips.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void check(unsigned w, unsigned h) {
  FlashStrips strips(w, h);
  Frame a(4 * w * h), b(a.size()), output(a.size());
  const Color red{180, 20, 0, 255}, blue{0, 20, 200, 255}, white{255, 255, 255, 255};
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, red);
    storeColor(b, i, blue);
  }
  const auto pixel = [&](unsigned x) { return readColor(output, 4 * (h / 2 * w + x)); };
  strips.render(a, b, output, .5);
  assert(pixel(w / 10) == blue && pixel(w / 2) == red && pixel(7 * w / 10) == blue);
  const Frame first = output;
  strips.render(a, b, output, .975);
  if (w == 320 && h == 180) {
    assert(pixel(254) == blue && pixel(255) == white && pixel(256) == blue);
  }
  strips.render(a, b, output, .5);
  assert(output == first);
  strips.render(a, b, output, 0);
  assert(output == a);
  strips.render(a, b, output, 1);
  assert(output == b);
}

int main() {
  check(320, 180);
  check(180, 320);
  check(101, 101);
  check(370, 200);
  check(470, 200);
}
"""


class FlashStripTests(unittest.TestCase):
    def test_order_clock_and_seek(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "strip-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
