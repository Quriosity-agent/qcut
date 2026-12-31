"""Fixed material texel size and default screen-space FXAA."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-fxaa.hpp"
#include <cassert>
#include <random>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

static void checkImpulse(int width, int height, int center, int side, int vertical) {
  const Sampler image(width, height);
  Frame src(width * height * 4), out(src.size());
  const std::size_t i = (height / 2 * width + width / 2) * 4;
  storeColor(src, i, {255, 255, 255, 255});
  const auto check = [&](std::size_t offset, int expected) {
    for (int channel = 0; channel < 4; ++channel)
      assert(out[offset + channel] == expected);
  };

  // The material's reference dimensions stay portrait even on a landscape output.
  ae::fxaa<720, 1280>(image, src, out);
  check(i, center);
  check(i - 4, side);
  check(i + 4, side);
  check(i - width * 4, vertical);
  check(i + width * 4, vertical);

  ae::fxaa(image, src, out);
  check(i, 64);
  check(i + 4, 0);
  check(i + width * 4, 1);
}

// A 20-step search plus one neighboring texel fits inside this halo.
// Rendering overlapping strips forces different tile boundaries on the same pixels.
static void checkStrips(std::size_t w, std::size_t h) {
  Frame src(4 * w * h), full(src.size()), joined(src.size());
  std::mt19937 rng(792);
  for (auto& byte : src) byte = static_cast<std::uint8_t>(rng());
  ae::fxaa(Sampler(w, h), src, full);
  constexpr std::size_t rows = 23, halo = 21;
  for (std::size_t top = 0; top < h; top += rows) {
    const auto bottom = std::min(h, top + rows);
    const auto begin = top > halo ? top - halo : 0;
    const auto end = std::min(h, bottom + halo);
    Frame out((end - begin) * w * 4);
    ae::fxaa(Sampler(w, end - begin), Pixels(src).subspan(begin * w * 4, out.size()), out);
    std::copy_n(out.begin() + (top - begin) * w * 4, (bottom - top) * w * 4,
                joined.begin() + top * w * 4);
  }
  assert(full == joined);
}

int main() {
  checkStrips(1, 73);
  checkStrips(257, 147);
  checkStrips(373, 723);
  checkImpulse(256, 144, 195, 4, 1);
  checkImpulse(180, 320, 207, 3, 3);
  checkImpulse(1920, 1080, 0, 0, 1);
  const Frame solid{18, 43, 127, 255};
  Frame out(solid.size());
  ae::fxaa<720, 1280>(Sampler(1, 1), solid, out);
  assert(out == solid);
}
"""


class FxaaViewportTests(unittest.TestCase):
    def test_reference_texel_size_across_aspects_and_scales(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "probe.cpp"
            binary = source.with_suffix("")
            source.write_text(PROBE)
            compiler = shlex.split(os.environ.get("CXX") or "c++")
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-I", str(Path(__file__).resolve().parent),
                 str(source), "-o", str(binary)],
                check=True, timeout=60,
            )
            subprocess.run([str(binary)], check=True, timeout=20)


if __name__ == "__main__":
    unittest.main()
