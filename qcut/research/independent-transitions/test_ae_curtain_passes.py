"""Isolated VAT pose selection, matte coverage and shadow composition."""

import os
from pathlib import Path
import shlex
import struct
import subprocess
import tempfile
import unittest
import zlib


PROBE = r"""
#include "ae-curtain.hpp"

#include <cassert>
#include <cmath>
#include <random>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;
using Frame = std::vector<std::uint8_t>;

static void testClock() {
  MediaArchive archive("ae-test-grid");
  CurtainGrid grid;
  grid.read(archive);
  const Sampler s(64, 32);
  std::vector<CurtainGrid::Sample> samples;
  const auto middle = [&](int frame) {
    const double progress = std::round(frame * 1e6 / 48) / 1e6;
    grid.raster(s, progress * 59 / 30, samples);
    return samples[16*64+32];
  };
  // Only row 51 has a tilted normal. Rounding the 60-frame clock first picks 52.
  assert(middle(43).nx == 0);
  const auto p = middle(44);
  assert(std::abs(p.nx / p.nz + .25f / (1 + .2f*std::sqrt(.75f))) < 1e-5f);
  assert(std::abs(p.ny / p.nz - .10f / (1 + .2f*std::sqrt(.75f))) < 1e-5f);
  assert(middle(45).nx == 0);
}

static void testMatte() {
  const Sampler s(29, 23);
  Frame rgba(s.width*s.height*4, 255);
  CurtainMatte matte;
  matte.prepare(s, rgba);
  assert(matte.opacity(14, 11, rgba) == 1);
  assert(matte.opacity(14, 0, rgba) == 0);
  assert(matte.opacity(14, 1, rgba) == 0);
  assert(matte.opacity(14, 2, rgba) == 1);
  assert(!matte.visible(14, 11, 9));
  assert(matte.visible(2, 11, 9));

  std::fill(rgba.begin(), rgba.end(), 127);
  matte.prepare(s, rgba);
  assert(matte.opacity(14, 11, rgba) == 0);
  std::fill(rgba.begin(), rgba.end(), 128);
  matte.prepare(s, rgba);
  assert(matte.opacity(14, 11, rgba) == 1);
  std::fill(rgba.begin(), rgba.end(), 0);
  matte.prepare(s, rgba);
  assert(!matte.visible(14, 11, 9));
  assert(!matte.visible(0, 0, 9));
}

static void testBinaryStencil() {
  const Sampler s(33, 29);
  Frame image(4*s.width*s.height);
  std::mt19937 random(9);
  CurtainMatte binary, reference;
  for (int threshold : {23, 60, 120}) {
    for (size_t i = 3; i < image.size(); i += 4)
      image[i] = (random() & 255) >= unsigned(threshold) ? 255 : 0;
    binary.prepare(s, image);
    // Force the fractional-alpha path with a change outside every queried footprint.
    for (int half : {0, 1}) {
      auto fractional = image;
      fractional[half ? 3 : image.size()-1] = 128;
      reference.prepare(s, fractional);
      for (int y = 0; y < 29; ++y)
        for (int x = half ? 16 : 0; x < (half ? 33 : 16); ++x)
          assert(binary.opacity(x, y, image) == reference.opacity(x, y, fractional));
    }
  }
}

static void testShadow() {
  const auto size = CurtainShadow::dimensions(Sampler(180, 320));
  assert(size.width == 125 && size.height == 224);
  const Sampler s(1, 1);
  const auto tiny = CurtainShadow::dimensions(s);
  assert(tiny.width == 1 && tiny.height == 1);
  Frame rgba{64, 122, 35, 255};
  CurtainMatte matte;
  CurtainShadow shadow;
  matte.prepare(s, rgba);
  const auto result = shadow.draw(s, tiny, rgba, matte);
  assert(std::equal(result.begin(), result.end(), rgba.begin(), rgba.end()));
}

int main() {
  testClock();
  testMatte();
  testBinaryStencil();
  testShadow();
}
"""


def write_pack(root):
    def grid(nx, ny):
        return b"".join(
            struct.pack("<6f", x * 2 / 51 - 1, 0, y * 2 / 51 - 1, nx, ny, 0)
            for y in range(52)
            for x in range(52)
        )

    flat = grid(0, -1)
    data = zlib.compress(flat * 51 + grid(.5, -(.75 ** .5)) + flat * 8)
    payload = struct.pack("<4I", 312, 3120, 1, len(data)) + data
    header = f"QCUTAE1 ae-test-grid {'0'*32} {128+len(payload)}"
    (root / "ae-test-grid.qcae").write_bytes((header.ljust(127) + "\n").encode() + payload)


class CurtainPassTests(unittest.TestCase):
    def test_pose_matte_and_shadow(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "probe.cpp"
            write_pack(root)
            source.write_text(PROBE)
            compiler = shlex.split(os.environ.get("CXX") or "c++")
            binary = source.with_suffix("")
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-I", str(Path(__file__).resolve().parent),
                 str(source), "-lz", "-o", str(binary)],
                check=True, timeout=60,
            )
            env = dict(os.environ, QCUT_TRANSITION_MEDIA_ROOT=str(root))
            subprocess.run([str(binary)], check=True, timeout=20, env=env)


if __name__ == "__main__":
    unittest.main()
