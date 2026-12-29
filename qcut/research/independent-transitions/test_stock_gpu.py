"""Exercise the actual stock shaders and force a failed GPU pass over a dirty surface."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "axis-motion.hpp"
#include "geometry.hpp"
#include "move-left.hpp"
#include "page-turn.hpp"
#include <cassert>
#include <cstdio>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

#ifdef FAIL_GPU
static int requests = 0;
bool qcut::transitions::renderRadialMetal(const Sampler&, Pixels, Pixels, Output out, float) {
  ++requests;
  std::fill(out.begin(), out.end(), 17);
  return false;
}
bool qcut::transitions::renderIrisMetal(const Sampler&, Pixels, Pixels, Output out, float) {
  std::fill(out.begin(), out.end(), 17);
  return false;
}
bool qcut::transitions::metalTextureRows(std::span<float> values, std::size_t) {
  std::fill(values.begin(), values.end(), -1.f);
  return false;
}
#elif defined(QCUT_METAL_RADIAL)
#import <Metal/Metal.h>
#endif

void slides() {
  for (const auto& [w, h] : {std::pair{480, 270}, {480, 31}, {352, 31}}) {
    Frame a(w * h * 4, 255), b(a), out(a);
    for (int i = 0; i < w * h; ++i) {
      a[i * 4] = 10;
      b[i * 4] = 190;
      a[i * 4 + 1] = b[i * 4 + 1] = (i % w) & 255;
    }
    MoveLeft left(w, h);
    AxisMotion right(w, h, "move-right");
    left.render(a, b, out, .25);
    const auto x = 4 * (w - w / 64 - 1);
    assert(out[x] == 10);
#if defined(QCUT_METAL_SINE) && !defined(FAIL_GPU)
    assert(out[x + 1] == (w == 352 ? 95 : 0));
#endif
    std::fwrite(out.data(), 1, out.size(), stdout);
    right.render(a, b, out, .25);
    const auto edge = 4 * (w / 64);
#if defined(QCUT_METAL_SINE) && !defined(FAIL_GPU)
    // The same horizontal cut has opposite ownership on two viewport heights.
    assert(out[edge] == (h == 270 ? 190 : 10));
    assert(out[edge + 1] == (h == 270 ? 223 : 0));
#else
    assert(out[edge] == 10);
#endif
    std::fwrite(out.data(), 1, out.size(), stdout);
  }
}

void irisEdge(int w, int h, double progress, int x, int y) {
  Frame a(w * h * 4, 47), b(a.size(), 221), out(a.size());
  Geometry iris(w, h, "circle-mask-in");
  iris.render(a, b, out, progress);
  assert(out.front() == 221 && out[4 * ((h / 2) * w + w / 2)] == 47);
#if defined(QCUT_METAL_RADIAL) && !defined(FAIL_GPU)
  for (int c = 0; c < 4; ++c) assert(out[4 * (y * w + x) + c] == 47);
#else
  (void)x; (void)y;
#endif
  std::fwrite(out.data(), 1, out.size(), stdout);
}

void pageRim() {
  constexpr int w = 1920, h = 1080;
  Frame a(w * h * 4, 255), b(a), out(a);
  PageTurn page(w, h);
  page.render(a, b, out, 1. / 12.);
#if defined(QCUT_METAL_SINE) && !defined(FAIL_GPU)
  // One UV rounding step beyond the curl exposes the opaque second page.
  const auto i = 4 * (1075 * w + 1718);
  for (int c = 0; c < 4; ++c) assert(out[i + c] == 0);
#endif
  std::fwrite(out.data(), 1, out.size(), stdout);
}

int main() {
#if defined(QCUT_METAL_RADIAL) && !defined(FAIL_GPU)
  if (!MTLCreateSystemDefaultDevice()) return 77;
#endif
  slides();
  pageRim();
  irisEdge(1920, 1080, 17. / 24, 1034, 227);
  irisEdge(720, 1280, 1. / 24, 670, 8);
  irisEdge(640, 480, 11. / 24, 311, 23);
  irisEdge(640, 360, 7. / 30, 81, 329);
  constexpr int w = 320, h = 180;
  Frame a(w * h * 4, 255), b(a), out(a);
  for (int k : {0, 1}) {
    auto& frame = k ? b : a;
    for (int y = 0; y < h; ++y) {
      for (int x = 0; x < w; ++x) {
        const auto i = 4 * (y * w + x);
        frame[i] = (x * 37 + y * 11 + k * 43) % 256;
        frame[i + 1] = (x * 3 + y * 19 + 127 * k) % 256;
        frame[i + 2] = 255 * ((x / 3 + y / 5 + k) % 2);
      }
    }
  }
  Geometry effect(w, h, "radial-zoom");
  effect.render(a, b, out, 0);
  assert(out == a);
  effect.render(a, b, out, 1);
  assert(out == b);
  Geometry(w, h, "horizontal-curtain").render(a, b, out, .5);
#ifdef FAIL_GPU
  assert(requests == 0);
#endif
  auto inspect = [&](int frame, int x, int y, Color expected) {
    effect.render(a, b, out, frame / 24.);
#if defined(QCUT_METAL_RADIAL) && !defined(FAIL_GPU)
    Frame direct(out.size());
    assert(renderRadialMetal(Sampler(w, h), a, b, direct, timeProgress(frame / 24.)));
    assert(direct == out);
    const auto pixel = readColor(out, 4 * (y * w + x));
    for (int c = 0; c < 4; ++c) assert(std::abs(pixel[c] - expected[c]) <= 1);
#else
    (void)x; (void)y; (void)expected;
#endif
    std::fwrite(out.data(), 1, out.size(), stdout);
  };
  inspect(8, 313, 30, {132, 82, 116, 255});
  const auto replay = out;
  inspect(14, 12, 13, {119, 133, 127, 255});
  inspect(12, 8, 13, {113, 125, 128, 255});
  inspect(8, 313, 30, {132, 82, 116, 255});
  assert(replay == out);
#ifdef FAIL_GPU
  assert(requests == 4);
#endif
}
"""


class StockShaderTests(unittest.TestCase):
    def probe(self, *, metal=False, fail=False):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as work:
            binary = Path(work) / "edge"
            args = [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror", "-I", ROOT]
            if metal or fail:
                args.extend(["-DQCUT_METAL_SINE", "-DQCUT_METAL_RADIAL"])
            if fail:
                args.append("-DFAIL_GPU")
            if metal:
                args.extend(["-fobjc-arc", "-framework", "Foundation", "-framework", "Metal",
                             ROOT / "noise-sine.mm", ROOT / "radial-metal.mm"])
            args.extend(["-x", "objective-c++" if metal else "c++", "-", "-o", binary])
            subprocess.run(args, input=PROBE, text=True, check=True, timeout=90)
            run = subprocess.run([binary], stdout=subprocess.PIPE, timeout=30)
            if metal and run.returncode == 77:
                self.skipTest("Metal device unavailable")
            run.check_returncode()
            self.assertGreater(len(run.stdout), 0)
            return run.stdout

    def test_failed_gpu_matches_cpu_on_all_frames(self):
        self.assertEqual(self.probe(fail=True), self.probe())

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_native_seams_page_iris_radial_phase_and_seek(self):
        self.probe(metal=True)


if __name__ == "__main__":
    unittest.main()
