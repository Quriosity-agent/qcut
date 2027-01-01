"""Composition time is quantized before applying the end inset."""

import json
import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent
PROBE = r"""
#include "ae-composition-clock.hpp"
#include <cassert>
#include <cmath>

using qcut::transitions::ae::CompositionClock;

int main() {
  constexpr CompositionClock window{
      "ae-airplane-ascent", "57db151e13d45720fcac6203ba5c2e13", "graph", 2, 11, 1};
  constexpr auto step = 1e-5;
  static_assert(window.endTrim(0) == step);
  static_assert(window.endTrim(step) == step);
  static_assert(window.endTrim(.001) == .001);
  const auto t = std::round(32. / 48 * 1e6) / 1e6;
  assert(t * (window.duration - window.endTrim(0)) < 1.333333);
  assert(t * window.duration > 1.333333);

  auto changed = window;
  changed.layers -= 1;
  assert(changed.endTrim(0) == 0);
  changed = window;
  changed.textures += 1;
  assert(changed.endTrim(0) == 0);
  changed = window;
  changed.duration = 1;
  assert(changed.endTrim(0) == 0);
  changed = window;
  changed.version = "11111111111111111111111111111111";
  assert(changed.endTrim(0) == 0);
  changed = window;
  changed.preset = "ae-other";
  assert(changed.endTrim(0) == 0);
  changed = window;
  changed.base = "clear";
  assert(changed.endTrim(0) == 0);

  constexpr CompositionClock plate{
      "ae-balloon-party", "a18b2d22ce9aad16e7bcda2aaa545bad", "B", 2, 2, 1};
  static_assert(plate.endTrim(0) == step);
  constexpr CompositionClock liquid{
      "ae-liquid", "4f3d7423079853528cb5b026ec8badc2", "graph", 1.24, 11, 1};
  static_assert(liquid.endTrim(step) == 0);
  static_assert(liquid.endTrim(.000001) == .000001);
}
"""


class CompositionClockTests(unittest.TestCase):
    def test_exact_revision_and_layout(self):
        with tempfile.TemporaryDirectory() as folder:
            executable = Path(folder) / "clock"
            compiler = shlex.split(os.environ.get("CXX") or "c++")
            subprocess.run([*compiler, "-std=c++20", "-I", ROOT, "-x", "c++", "-",
                            "-o", executable], input=PROBE, text=True, check=True, timeout=60)
            subprocess.run([executable], check=True, timeout=10)

    def test_new_imports_apply_the_inset_once(self):
        catalog = ROOT.parents[1] / "electron/native-pipeline/transitions/ae-media-recipes.json"
        recipes = {recipe["id"]: recipe for recipe in json.loads(catalog.read_text())}
        for name in ("ae-airplane-ascent", "ae-paper-unfold", "ae-pop-flash", "ae-balloon-party"):
            with self.subTest(preset=name):
                self.assertEqual(recipes[name]["trim"], .00001)
        self.assertEqual(recipes["ae-ripple-prism"]["seconds"], 1.35)
        self.assertEqual(recipes["ae-ripple-prism"].get("trim", 0), 0)


if __name__ == "__main__":
    unittest.main()
