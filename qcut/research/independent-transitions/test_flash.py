"""Rounding of the flash pulses, read through the public renderer without a GPU."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "flash-gate.hpp"
#include <cassert>
#include <vector>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

// One opaque row holds every byte, rising in A and falling in B. The result is the output level
// for each byte of the clip that should be visible.
std::array<int, 256> levels(std::string_view id, double progress, int alpha) {
  Frame a(4 * 256, 255), b(a), out(a);
  for (int x = 0; x < 256; ++x)
    for (int k = 0; k < 3; ++k) b[4 * x + k] = 255 - (a[4 * x + k] = x);
  FlashGate(256, 1, id).render(a, b, out, progress);
  const auto& visible = id == "flash-black" && progress >= .5 ? b : a;
  std::array<int, 256> table{};
  for (std::size_t i = 0; i < out.size(); i += 4) {
    assert(out[i] == out[i + 1] && out[i] == out[i + 2] && out[i + 3] == alpha);
    table[visible[i]] = out[i];
  }
  return table;
}

int main(int, char** argv) {
  const std::string_view id = argv[1];
  if (id != "exposure-white") {
    // At a quarter and three quarters the pulse mixes 1:1, so every other byte ends on a half.
    for (double progress : {.25, .75}) {
      const auto table = levels(id, progress, 255);
      for (int x = 0; x < 256; ++x) {
        // As a float x / 255 is never below the exact value, so halves of black go up. White
        // rounds again: 2^24 = 65793 * 255 + 1 makes x / 255 equal to 65793 * x + 1 steps of
        // 2^-24 from 128 on, and halving the sum with 1 to even steps ends above the half only
        // if x % 4 == 2. Smaller x end below it, except 0, which stays on 127.5.
        if (id == "flash-black") assert(table[x] == (x + 1) / 2);
        else assert(table[x] == (x + 255) / 2 + (x == 0 || (x >= 128 && x % 4 == 2)));
      }
    }
    return 0;
  }
  // The exposed layer is mixed in the same pass, so only the final value is rounded.
  for (double progress : {.05, .125, .2, .25, .3, .5, .7, .9}) {
    const auto table = levels(id, progress, 253);
    const double u = std::min(progress, 1 - progress), alpha = 1 - 1. / 128;
    const double gain = std::exp2(16 * u * u * (3 - 2 * u));
    for (int x = 0; x < 256; ++x) {
      const double base = x / 255.;
      const double light = std::min(1., std::max(1. / 256, base - 1. / 128) * gain * alpha);
      assert(std::abs(table[x] - 255 * (base + (light - base) * alpha)) < .501);
    }
  }
  // Fully exposed, 63 and 191 mix to 253.5 and 254.5. The nearest floats lie below and above.
  const auto table = levels(id, .5, 253);
  assert(table[63] == 253 && table[191] == 255);
}
"""


class FlashGateTests(unittest.TestCase):
    def test_pulses_round_once_like_the_shader(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "flash-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90, cwd=directory,
            )
            for effect in ("flash-black", "flash-white", "exposure-white"):
                with self.subTest(effect):
                    subprocess.run([binary, effect], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
