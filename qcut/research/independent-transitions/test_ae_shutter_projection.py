"""Six-plane projection and shutter sampling on synthetic premultiplied frames."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "ae-tilt-shutter.hpp"
#include <cassert>
#include <random>
#ifdef QCUT_METAL_AE_MOTION
#import <Metal/Metal.h>
#endif

using namespace qcut::transitions;
using namespace qcut::transitions::ae;
using Bytes = std::vector<std::uint8_t>;

void checkSampling(const Sampler& size) {
  Bytes input(4 * size.width * size.height);
  std::mt19937 random(1937);
  for (auto& c : input) c = std::uint8_t(random() >> 24);
  Color expected{}, actual{};
  for (int i = 0; i < 513; ++i) {
    const UV uv{i / 512.f, ((i * 73) % 513) / 512.f};
    const Color color = rgba8::sampleBytesXY(size, input, uv.u * size.width, uv.v * size.height);
    for (int k = 0; k < 4; ++k) expected[k] += color[k];
    TiltShutter::accumulateTap(size, input, uv, actual);
    assert(actual == expected);
  }
}

void checkLens() {
  ShutterProjection camera;
  const Sampler canvas{180,320}, texture{101,180};
  const float focal = camera.setLens(canvas, texture, 39.6f);
  assert(std::abs(focal - 1.5624039f) < 1e-6f);
  assert(std::abs(camera.projection[0] - 0.35913318f) < 1e-6f);
  assert(std::abs(camera.projection[5] - 0.64003938f) < 1e-6f);
}

#ifdef QCUT_METAL_AE_MOTION
void checkBackFaceCoverage() {
  const Sampler size{640, 360};
  Bytes input(4 * size.width * size.height, 255), out(input.size());
  ShutterProjection camera;
  const float distance = camera.setLens(size, size, 39.6f);
  const float aspect = float(size.width) / size.height, scale = .75f;
  const float rightX = float(-aspect * scale * std::sqrt(3.) / 2);
  const float rightZ = aspect * scale / 2;
  for (auto& p : camera.frames) p = {{rightX,0,rightZ}, {0,scale,0}, {0,0,-distance}};
  camera.taps = 1;
  camera.twoSided = 1;
  assert(camera.metal(size, input, size, out));
  // Intersect each pixel's ray analytically with the 150-degree card.
  for (unsigned y = 0; y < size.height; ++y) {
    for (unsigned x = 0; x < size.width; ++x) {
      const double dx = (2. * x + 1 - size.width) / size.height;
      const double dy = 1 - (2. * y + 1) / size.height;
      const double u = dx / (rightX + dx * rightZ / distance);
      const double v = dy * (1 - u * rightZ / distance) / scale;
      const bool inside = std::abs(u) <= 1 && std::abs(v) <= 1;
      assert(out[4 * (y * size.width + x) + 3] == (inside ? 255 : 0));
    }
  }
}

void checkProjectedOverlay() {
  const Sampler plate{2,6}, canvas{1,3};
  Bytes input(4 * plate.width * plate.height);
  Bytes out{0,0,0,255, 4,8,16,64, 20,40,80,192};
  ShutterProjection camera;
  const float distance = camera.setLens(canvas, canvas, 39.6f);
  const float aspect = float(canvas.width) / canvas.height;
  camera.frames.front() = {{aspect,0,0}, {0,1,0}, {0,0,-distance}};
  camera.taps = 1;
  camera.twoSided = 1;
  // The first footprint averages to red 136.5 and alpha 225.25.
  // Reconstructing straight color before blending rounds the tie up.
  for (int i = 0; i < 4; ++i) {
    storeColor(input, 4 * i, {136.f + (i % 2), 42, 18, i ? 225.f : 226.f});
    storeColor(input, 4 * (4 + i), {128, 64, 32, 128});
  }
  assert(!camera.metal(plate, Pixels(input).first(input.size() - 1), canvas, out, out));
  assert(!camera.metal(plate, input, canvas, out, Pixels(out).first(out.size() - 1)));
  assert(camera.metal(plate, input, canvas, out, out));
  assert((out == Bytes{137,42,18,255, 130,68,40,160, 20,40,80,192}));
}

void checkFrame() {
  const Sampler size{8,5};
  Bytes input(4 * size.width * size.height), back(input), out(input), flipped(input);
  for (unsigned y = 0; y < size.height; ++y) {
    for (unsigned x = 0; x < size.width; ++x) {
      const auto offset = 4 * (y * size.width + x);
      storeColor(input, offset, {float(11 * x), float(23 * y), 87, x % 2 ? 128.f : 255.f});
      storeColor(back, offset, {21, float(13 * y), float(17 * x), 255});
    }
  }
  ShutterProjection camera;
  const float distance = camera.setLens(size, size, 39.6f);
  const float aspect = float(size.width) / size.height;
  for (auto& p : camera.frames) p = {{aspect,0,0}, {0,1,0}, {0,0,-distance}};
  camera.taps = 1;
  assert(camera.metal(size, input, size, out));
  assert(out == input);
  camera.taps = 24;
  assert(camera.metalBottomUp(size, input, size, flipped));
  const auto row = 4 * size.width;
  for (unsigned y = 0; y < size.height; ++y) {
    assert(std::equal(input.begin() + row * y, input.begin() + row * (y + 1),
                      flipped.begin() + row * (size.height - 1 - y)));
  }

  // A reversed card shows its mirrored back only on a two-sided shutter.
  for (auto& p : camera.frames) p.right[0] = -aspect;
  assert(camera.metal(size, input, size, out));
  assert(std::all_of(out.begin(), out.end(), [](auto v) { return v == 0; }));
  camera.twoSided = 1;
  assert(camera.metal(size, input, size, out));
  for (unsigned y = 0; y < size.height; ++y) {
    for (unsigned x = 0; x < size.width; ++x) {
      assert(readColor(out, 4 * (y * size.width + x)) ==
             readColor(input, 4 * (y * size.width + size.width - 1 - x)));
    }
  }
  for (auto& p : camera.frames) p.right[0] = aspect;
  camera.twoSided = 0;

  // Move the layer right by two columns. Mirroring should fill only one additional tile.
  for (auto& p : camera.frames) p.center[0] = aspect * .5f;
  for (float border : {0.f, 1.f}) {
    camera.border = border;
    assert(camera.metal(size, input, size, out, back));
    for (int y = 0; y < int(size.height); ++y) {
      for (int x = 0; x < int(size.width); ++x) {
        const int col = x < 2 ? 1 - x : x - 2;
        const auto base = 4 * (y * size.width + x);
        const Color src = x < 2 && !border ? Color{} : readColor(input, 4 * (y * size.width + col));
        for (int k = 0; k < 4; ++k) {
          const float expected = src[k] + back[base + k] * (1 - src[3] / 255.f);
          assert(std::abs(out[base + k] - expected) <= 1.f);
        }
      }
    }
  }
  for (auto& p : camera.frames) p.center[0] = aspect * 4;
  assert(camera.metal(size, input, size, out, back) && out == back);
  assert(!camera.metal(size, input, size, out, Pixels(back).first(back.size() - 1)));
  assert(!camera.metal(size, {}, size, out));
  camera.taps = 0;
  assert(!camera.metal(size, input, size, out));
}
#endif

int main() {
  checkLens();
  checkSampling({1,1});
  checkSampling({31,17});
  checkSampling({17,61});
#ifdef QCUT_METAL_AE_MOTION
  if (!MTLCreateSystemDefaultDevice()) return 77;
  checkFrame();
  checkBackFaceCoverage();
  checkProjectedOverlay();
#endif
}
"""


class ShutterProjectionTests(unittest.TestCase):
    def run_probe(self, *, metal):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        flags = ["-x", "c++"]
        if metal:
            flags = [
                "-DQCUT_METAL_AE_MOTION", "-fobjc-arc",
                "-framework", "Metal", "-framework", "Foundation",
                ROOT / "ae-motion-metal.mm", "-x", "objective-c++",
            ]
        with tempfile.TemporaryDirectory() as work:
            binary = Path(work) / "shutter"
            subprocess.run([
                *compiler, "-std=c++20", "-O3", "-Wall", "-Wextra", "-Werror",
                "-I", ROOT, *flags, "-", "-lz", "-o", binary,
            ], input=PROBE, text=True, check=True, timeout=120)
            result = subprocess.run([binary], timeout=30)
            if result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()

    def test_cpu_sampling_and_rounded_aspect(self):
        self.run_probe(metal=False)

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_bottom_origin_mirror_and_composite(self):
        self.run_probe(metal=True)
