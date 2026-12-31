"""Reproducible startup clocks for the two-layer tiled tunnel."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "camera-effect.hpp"
#include <cassert>

using namespace qcut::transitions;
using camera::TunnelClock;

void syntax() {
  for (const char* bad : {"", ":", "0:", ":1", "01:1", "0:01", "0:0", "-1:1",
                          "+1:1", " 1:2", "2:1 ", "2:1x", "0:1:2", "0:1,", ",4:1",
                          "1:2,,3:4", "200:1", "0:60001", "0:4294967297",
                          "4:1,4:2", "4:1,3:2", "4:1,5:1", "4:2,5:1"}) {
    try {
      TunnelClock::parse(bad);
      assert(false);
    } catch (const std::invalid_argument&) {}
  }
  const auto clock = TunnelClock::parse("0:1,35:2,199:60000");
  assert(clock.startMs(0) == 1 && clock.startMs(35) == 2 && clock.startMs(199) == 60000);
  assert(std::abs(clock.startMs(34) - 1.034) < 1e-10);
  assert(std::abs(clock.startMs(36) - 2.001) < 1e-10);
  const auto late = TunnelClock::parse("199:9");
  assert(std::abs(late.startMs(198) - .199) < 1e-10 && late.startMs(199) == 9);
}

auto positions(const TunnelClock& clock, double ms) {
  std::array<float, 200> z{};
  camera::tunnelTiles(ms, [&](int x, int y, depth::Vec pos, int layer) {
    z[2 * (x * 10 + y) + layer] = pos.z;
  }, clock);
  return z;
}

void sample() {
  const auto normal = positions({}, 740);
  const auto delayed = positions(TunnelClock::parse("20:1,125:2"), 740);
  for (int i = 0; i < 20; ++i) assert(normal[i] == delayed[i]);
  assert(normal[20] > delayed[20]);
  assert(normal[126] > delayed[126]);
  const auto pause = TunnelClock::parse("20:100");
  assert(positions(pause, 50)[21] == -26);
  assert(positions(pause, 50)[20] == -5);
  assert(positions(pause, 900)[21] < -26);
  const auto tail = positions(pause, 1700);
  assert(tail[20] < 16 && tail[21] < -25);
  assert(tail[0] == 16 && tail[1] == -25);
}

void coplanarOrder() {
  int count = 0, previous = -1;
  float depth = -1000;
  camera::tunnelTiles(1333.334, [&](int x, int y, camera::Vec pos, int layer) {
    assert(layer == (count < 100));
    const int index = x * 10 + y;
    if (count % 100) {
      assert(depth <= pos.z);
      if (depth == pos.z) assert(previous < index);
    }
    previous = index;
    depth = pos.z;
    ++count;
  }, TunnelClock::parse("47:2,141:3,158:4"));
  assert(count == 200);
}

void seek() {
  using Frame = std::vector<std::uint8_t>;
  constexpr int w = 128, h = 72;
  Frame a(w * h * 4), b(a.size()), out(a.size()), reference(a.size());
  for (unsigned i = 0; i < w*h; ++i) {
    storeColor(a, i*4, {float(i % w), float(i / w), 200, 255});
    storeColor(b, i*4, {255, 255, 0, 255});
  }
  CameraEffect base(w, h, "camera-tunnel");
  CameraEffect replay(w, h, "camera-tunnel", 48, 27, TunnelClock::parse("20:1"));
  base.render(a, b, out, .4);
  replay.render(a, b, reference, .4);
  assert(reference != out);
  for (const double t : {.92, .11, .4}) replay.render(a, b, out, t);
  assert(out == reference);
  replay.render(a, b, out, 0);
  assert(out == a);
  replay.render(a, b, out, 1);
  assert(out == b);
}

int main() {
  syntax();
  sample();
  coplanarOrder();
  seek();
}
"""


class TunnelClockTests(unittest.TestCase):
    def test_clock_validation_sampling_and_random_access(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "tunnel-clock"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
