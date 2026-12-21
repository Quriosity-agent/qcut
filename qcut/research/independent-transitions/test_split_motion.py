"""Native 320x180 solid-color probes for the independent shutter and flash paths."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "split-motion.hpp"
#include "flash-gate.hpp"
#include <cassert>

using namespace qcut::transitions;
using Buffer = std::vector<std::uint8_t>;

template<class Effect>
void verify(std::string_view name, std::array<double, 3> red,
            std::array<int, 4> corners) {
  assert(Effect::supports(name));
  Effect effect(320, 180, name);
  Buffer a(320 * 180 * 4), b(a.size()), frame(a.size());
  for (unsigned i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180, 20, 0, 255});
    storeColor(b, i, {0, 20, 200, 255});
  }
  for (int step : {0, 3, 2, 1, 4, 2}) {
    effect.render(a, b, frame, step / 4.);
    if (step == 0 || step == 4) {
      assert(frame == (step == 0 ? a : b));
      continue;
    }
    double sum = 0;
    for (unsigned i = 0; i < frame.size(); i += 4) sum += frame[i];
    assert(std::abs(sum / (320 * 180) - red[step - 1]) < 1.01);
    if (step == 2) {
      unsigned k = 0;
      for (int y : {14, 160}) {
        for (int x : {24, 290}) {
          assert(std::abs(frame[4 * (320 * y + x)] - corners[k++]) <= 1);
        }
      }
    }
  }
  Effect odd(5, 3, name);
  a.resize(60);
  b.resize(60);
  frame.resize(60);
  b[3] = 127;
  odd.render(a, b, frame, .37);
  const auto before = frame;
  odd.render(a, b, frame, .81);
  odd.render(a, b, frame, .37);
  assert(before == frame);
  frame.pop_back();
  try {
    odd.render(a, b, frame, .5);
    assert(false);
  } catch (const std::invalid_argument&) {}
}

int main() {
  verify<SplitMotion>("shutter-east", {154.969, 69.188, 21.062}, {180,0,0,180});
  verify<SplitMotion>("shutter-west", {154.875, 71.219, 21.188}, {0,180,180,0});
  verify<SplitMotion>("shutter-rise", {155, 69.278, 21.056}, {180,0,0,180});
  verify<SplitMotion>("shutter-fall", {154.889, 71.167, 21.222}, {0,180,180,0});
  verify<SplitMotion>("strip-horizontal", {129.425, 51.832, 11.674}, {90,90,94,94});
  verify<SplitMotion>("strip-vertical", {129.661, 65.352, 26.387}, {90,94,90,94});
  verify<SplitMotion>("strip-diagonal", {153.155, 71.675, 7.245}, {69,76,106,69});
  verify<FlashGate>("flash-white", {217,255,217}, {255,255,255,255});
  verify<FlashGate>("flash-black", {90,0,0}, {0,0,0,0});
  verify<FlashGate>("exposure-white", {254,254,254}, {254,254,254,254});
  assert(!FlashGate::supports("shutter-east"));
  assert(!SplitMotion::supports("flash-white"));
}
"""


class ShutterTests(unittest.TestCase):
    def test_solid_frames_and_seeks(self):
        with tempfile.TemporaryDirectory() as tmp:
            exe = Path(tmp) / "shutter"
            subprocess.run(
                [*shlex.split(os.environ.get("CXX") or "c++"), "-std=c++20", "-O2",
                 "-Wall", "-Wextra", "-Werror", "-I", Path(__file__).resolve().parent,
                 "-x", "c++", "-", "-o", exe],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([exe], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
