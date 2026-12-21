"""Test AE pass contracts and require actual shader execution on Metal hardware."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "band-slide.hpp"
#include "circle-split.hpp"
#include "smoke.hpp"
#include <cassert>
#ifdef QCUT_METAL_BANDS
#import <Metal/Metal.h>
#include "particle-effect.hpp"
#endif

using namespace qcut::transitions;

void checkModules() {
  ae::LayerStack<int, 2> stack;
  assert(stack.visible().empty());
  stack.append(8);
  stack.append(9);
  try {
    stack.append(10);
    assert(false);
  } catch (const std::length_error&) {}
  assert(stack.visible().size() == 2 && stack.visible()[0] == 8 && stack.visible()[1] == 9);
  const auto rows = ae::RowMask::between(1920, 0.298, 0.702);
  assert(rows.begin == 572 && rows.end == 1348 && rows.edge == 0);
  assert(ae::RowMask::between(45, 0, 0.3).end == 13);
  const auto edge = ae::RowMask::between(45, 0.7, 1);
  assert(edge.begin == 31 && edge.edge > 0);
  assert(edge.covers(.95f, .3f, true) && !edge.covers(.95f, .3f, false));
  for (double top : {-0.5, 0.9, double(NAN)}) {
    try {
      ae::RowMask::between(100, top, 0.8);
      assert(false);
    } catch (const std::invalid_argument&) {}
  }
  const auto uv = ae::Placement{.65f, .35f, 2}.inverse(.65f, .35f);
  assert(uv.inside() && uv.u == .5f && uv.v == .5f);
  assert(ae::mirror(-.25f) == .25f && ae::mirror(3.25f) == .75f);
  const auto turned = ae::Rotation(90).inverse(Sampler(80, 40), 50, 20);
  assert(std::abs(turned.u - .5f) < 1e-6 && std::abs(turned.v - .25f) < 1e-6);
  const Color a{127, 0, 0, 255}, b{0, 0, 255, 255};
  assert(ae::normal(a, b, 0) == a && ae::normal(a, b) == b);
  assert(ae::applyMatte(a, 0) == Color{} && ae::applyMatte(b, 255) == b);
  assert(ae::quantize(ae::straightMix(a, b)) == b);
  const ae::Shutter still(.5f, .5f, .5f, .5f, .75, 1.8);
  const ae::Shutter travel(.8f, .5f, .5f, .5f, .75, 1.8);
  assert(still.taps == 8 && travel.taps == 14);
  for (unsigned i = 0; i < still.taps; ++i) assert(still.coordinate(uv, i) == uv.u);
}

void checkParallelPass(const Sampler& image) {
  std::vector<std::uint8_t> serial(4 * image.width * image.height);
  for (std::size_t i = 0; i < serial.size(); ++i) serial[i] = (17 * i + 33) % 256;
  auto tiled = serial;
  const auto pixel = [](Pixels background, float x, float y, std::size_t offset) {
    const Color front{std::fmod(x, 73.f), std::fmod(y, 31.f), 51, 96};
    return ae::normal(readColor(background, offset), front, .875f);
  };
  ae::pass(image, serial, [&](float x, float y, std::size_t i) { return pixel(serial, x, y, i); });
  ae::parallelPass(image, tiled, [&](float x, float y, std::size_t i) { return pixel(tiled, x, y, i); });
  assert(serial == tiled);
}

void render(std::size_t w, std::size_t h) {
  Sampler image(w, h);
  std::vector<std::uint8_t> a(4*w*h), b(a.size()), out(a.size()), again(a.size());
  for (std::size_t i = 0; i < a.size(); ++i) {
    a[i] = i * 13 + 7;
    b[i] = i * 23 + 17;
  }
  BandSlide slide(w, h);
  slide.render(a, b, out, .5);
  slide.render(a, b, again, .91);
  slide.render(a, b, again, .02);
  slide.render(a, b, again, .5);
  assert(out == again && out != a && out != b);
  slide.render(a, b, again, 0);
  assert(again == a);
  slide.render(a, b, again, 1);
  assert(again == b);
#ifdef QCUT_METAL_BANDS
  Pixels left = a, right = b;
  AEInputs inputs;
  inputs.prepare(left, right);
  const auto params = BandSlideAnimation().sample(.5);
  assert(renderBandsMetal(image, left, right, again, params, bandLayers(h, params)));
  assert(again == out);
  assert(renderSmokeMetal(image, left, right, again, SmokeAnimation().sample(.4)));
  const auto circle = CircleSplitAnimation().sample(.48);
  assert(renderCircleMetal(image, left, right, again, CircleMatte::rasterize(image),
                           circle, CircleStack(circle, false)));
#endif
}

#ifdef QCUT_METAL_BANDS
void checkParticles() {
  constexpr std::size_t width = 320, height = 180;
  std::vector<std::uint8_t> a(width * height * 4), b(a), first(a), second(a);
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180, 20, 0, 255});
    storeColor(b, i, {0, 20, 200, 255});
  }
  ParticleField effect(width, height);
  effect.render(a, b, first, 0);
  effect.render(a, b, second, 1);
  assert(first == a && second == b);
  effect.render(a, b, first, .25);
  effect.render(a, b, second, .91);
  effect.render(a, b, second, .25);
  assert(first == second);
  double red = 0;
  for (std::size_t i = 0; i < first.size(); i += 4) {
    red += first[i];
    assert(first[i + 3] == 255);
  }
  // Native 320x180 opaque plates average 1.225 red at the quarter mark.
  assert(std::abs(red / (width * height) - 1.225) < .1);
  std::fill(a.begin(), a.end(), 0);
  for (std::size_t i = 0; i < b.size(); i += 4) b[i + 3] = 64;
  ParticleField cut(width, height);
  cut.render(a, b, first, .95);
  cut.render(a, b, second, .95);
  assert(first != second);
  ParticleField next(width, height);
  next.render(a, b, second, .95);
  assert(first == second);
}
#endif

int main() {
#ifdef QCUT_METAL_BANDS
  if (!MTLCreateSystemDefaultDevice()) return 77;
  checkParticles();
#endif
  checkModules();
  checkParallelPass(Sampler(17, 9));
  checkParallelPass(Sampler(257, 323));
  checkParallelPass(Sampler(16384, 3));
  render(96, 45);
  render(45, 96);
  render(96, 250);
  render(96, 45);
}
"""


class AeCompositorTests(unittest.TestCase):
    def run_probe(self, *, metal=False):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        args = ["-std=c++20", "-O2", "-I", ROOT]
        if metal:
            args.extend(["-DQCUT_METAL_BANDS", "-DQCUT_METAL_SMOKE", "-DQCUT_METAL_CIRCLE",
                         "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation"])
            args.extend(ROOT / f"{name}-metal.mm" for name in ("band-slide", "smoke", "circle-split", "particle"))
        with tempfile.TemporaryDirectory() as folder:
            binary = Path(folder) / "compositor"
            mode = "objective-c++" if metal else "c++"
            subprocess.run([*compiler, *args, "-x", mode, "-", "-o", binary],
                           input=PROBE, text=True, check=True, timeout=90)
            result = subprocess.run([binary], timeout=30)
            if metal and result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()

    def test_shared_passes_and_seeks(self):
        self.run_probe()

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_metal_pipelines_without_cpu_fallback(self):
        self.run_probe(metal=True)


if __name__ == "__main__":
    unittest.main()
