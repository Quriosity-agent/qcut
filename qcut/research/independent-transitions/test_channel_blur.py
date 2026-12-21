"""Check multi-pass blur against native samples using generated RGBA ramps."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "channel-blur.hpp"
#include "spin-blur.hpp"
#include <cassert>
#include <type_traits>
#ifdef QCUT_METAL_CHANNEL_BLUR
#import <Metal/Metal.h>
#endif

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

template<class Effect = ChannelBlur>
void check(std::string_view id, Color middle, Color right, Color after, Color late) {
  constexpr bool spinBlur = std::is_same_v<Effect, SpinBlur>;
  constexpr unsigned width = 128, height = 80;
  Frame a(width * height * 4), b(a.size()), out(a.size());
  for (unsigned y = 0; y < height; ++y) {
    for (unsigned x = 0; x < width; ++x) {
      const unsigned i = 4 * (y * width + x);
      for (unsigned k : {0u, 1u}) {
        auto& pixels = k ? b : a;
        pixels[i] = (2*x + y + 60*k) % 256;
        pixels[i+1] = (3*y + 100*k) % 256;
        pixels[i+2] = (x*y/48 + 97*k) % 256;
        pixels[i+3] = 255;
      }
    }
  }
  const auto compare = [&](unsigned x, unsigned y, Color expected) {
    Color actual = readColor(out, 4 * (y * width + x));
    for (unsigned k = 0; k < 4; ++k) assert(std::abs(expected[k] - actual[k]) <= 2);
  };
  Effect effect(width, height, id);
  assert(Effect::supports(id));
  for (int run = 0; run < 2; ++run) {
    effect.render(a, b, out, 0);
    assert(out == a);
    effect.render(a, b, out, 19./40);
    if (id.starts_with("chroma-")) assert(out == a);
    effect.render(a, b, out, spinBlur ? .375 : .5);
    compare(19, 13, middle);
    if (spinBlur) effect.render(a, b, out, .4);
    compare(96, 26, right);
    effect.render(a, b, out, 21./40);
    compare(37, 62, after);
    effect.render(a, b, out, .6);
    effect.render(a, b, out, spinBlur ? .975 : .625);
    compare(76, 20, late);
    effect.render(a, b, out, 1);
    assert(out == b);
  }
  try {
    effect.render(a, b, Output(out).first(1), .5);
    assert(false);
  } catch (const std::invalid_argument&) {}
}

void checkSpin() {
  // The 33/25 cut falls between frames 15 and 16. The last spatial interval
  // affects the incoming motion exposure at frame 39.
  check<SpinBlur>("spin-ccw-ii", {133,49,20,255}, {165,201,121,255},
                  {244,80,182,255}, {232,160,128,255});
  check<SpinBlur>("spin-cw-ii", {79,200,8,255}, {55,142,197,255},
                  {148,233,117,255}, {232,160,128,255});
  const auto p = spin::exposure(Sampler(320, 180), 1.56, false);
  assert(std::abs(p.arc - .04011379f) < .000001f);
  assert(std::abs(p.taps.front().sine - .9056727f) < .00001f);
  assert(std::abs(p.taps.front().x - 24.02825f) < .001f);
  Frame a(7*13*4, 255), b(a.size(), 0), out(a.size());
  SpinBlur effect(7, 13, "spin-cw-ii");
  effect.render(a, b, out, .3);
  assert(out == a);
  effect.render(b, b, out, .5);
  assert(out == b);
}

int main() {
#ifdef QCUT_METAL_CHANNEL_BLUR
  if (!MTLCreateSystemDefaultDevice()) return 77;
  Frame white(32 * 4, 255), result(white.size());
  const Sampler frame(4, 8);
  assert(spin::renderMetal(frame, spin::extent(frame, false), white, result,
                           spin::exposure(frame, 1.32, false)));
  assert(result == white);
  assert(channel::renderMetal(frame, white, white, result, channel::foreground(frame, .5, false)));
  for (std::size_t i = 0; i < result.size(); i += 4) assert(result[i] == 255);
#endif
  // Frames 20, 21 and 25 of the 41-frame reference window.
  check("vertical-blur", {81,89,54,255}, {120,128,101,255}, {181,80,120,255}, {232,160,128,255});
  check("diagonal-blur", {174,217,157,255}, {39,253,232,255}, {255,45,214,255}, {252,174,139,255});
  check("zoom-back", {109,79,22,255}, {192,98,54,255}, {208,79,149,255}, {231,167,131,255});
  check("chroma-ccw", {126,0,0,255}, {36,181,124,255}, {104,70,12,255}, {171,75,35,255});
  check("chroma-cw", {64,135,3,255}, {200,28,18,255}, {190,232,75,255}, {200,101,54,255});
  check("abstract-foreground", {83,128,23,248}, {93,132,29,255}, {89,138,27,255}, {102,133,35,247});
  check("abstract-foreground-ii", {108,129,73,230}, {107,129,83,244}, {109,142,79,253}, {178,146,100,192});
  checkSpin();
  assert(!ChannelBlur::supports("chroma"));
  try {
    ChannelBlur effect(4, 4, "chroma");
    assert(false);
  } catch (const std::invalid_argument&) {}
}
"""


class ChannelBlurTests(unittest.TestCase):
    def probe(self, *, metal=False):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / ("probe.mm" if metal else "probe.cpp")
            source.write_text(PROBE)
            binary = root / "check"
            flags = ["-DQCUT_METAL_CHANNEL_BLUR", "-DQCUT_METAL_SPIN_BLUR",
                     "-fobjc-arc", "-framework", "Metal",
                     "-framework", "Foundation", ROOT / "channel-blur-metal.mm",
                     ROOT / "spin-blur-metal.mm"] if metal else []
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", ROOT, source, *flags, "-o", binary],
                check=True, timeout=90,
            )
            result = subprocess.run([binary], timeout=30)
            if metal and result.returncode == 77:
                self.skipTest("No Metal device")
            result.check_returncode()

    def test_cpu(self):
        self.probe()

    @unittest.skipUnless(sys.platform == "darwin", "Requires Metal")
    def test_metal(self):
        self.probe(metal=True)


if __name__ == "__main__":
    unittest.main()
