"""Cross-frame composition and glow window boundaries."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "soft-memory.hpp"
#include "wave-slide.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void check(unsigned w, unsigned h) {
  Frame a(4 * w * h), b(a.size()), out(a.size());
  const Color red{180, 20, 0, 255}, blue{0, 20, 200, 255};
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, red);
    storeColor(b, i, blue);
  }
  SoftMemory glow(w, h);
  glow.render(a, b, out, .2);
  assert(readColor(out, 0) == Color({223, 35, 0, 255}));
  glow.render(a, b, out, .3);
  assert(out == a);
  glow.render(a, b, out, .72);
  assert(out == b);
  glow.render(a, b, out, .64);
  assert(out[2] > 200 && out[0] == 0);
  glow.render(a, b, out, .639);
  assert(out[0] > 180 && out[2] == 0);

  WaveSlide wave(w, h);
  wave.render(a, b, out, .5);
  assert(out == b);
  wave.render(a, b, out, .45);
  assert(out == a);
  wave.render(a, b, out, .5);
  const Frame held = out;
  assert(out[4 * w * (h / 2) + 2] > 165);
  assert(out[4 * (w * (h / 2 + 1) - 1)] == 180);
  wave.render(b, b, out, .5);
  assert(out == held);
  wave.render(a, b, out, .55);
  assert(out == b);
  wave.render(a, b, out, 0);
  assert(out == a);
  wave.render(a, b, out, .5);
  assert(out == b);

  const Sampler image(w, h);
  assert(ae::GaussianBlur(image, 200, true).size.width == w / 2);
  assert(ae::GaussianBlur(image, 201, true).size.width == w / 4);
  assert(ae::GaussianBlur(image, 501, true).size.width == w / 8);
}

int main() {
  check(160, 90);
  check(90, 160);
}
"""

class AEStreakTests(unittest.TestCase):
    def test_held_layer_and_glow(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "streak-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
