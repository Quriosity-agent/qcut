"""Camera, stacking order and cut overlap for ForwardCards."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#include "ae-forward-cards.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

// At the cut the new card lands on the finished previous frame, so the old rim is smoothed twice.
static void checkCut() {
  constexpr int width = 256, height = 144;
  Frame a(width * height * 4), b(a.size()), out(a.size());
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180, 20, 0, 255});
    storeColor(b, i, {0, 20, 200, 255});
  }
  ae::ForwardCards cards(width, height, 1. / 36);
  const auto render = [&](int tick) { cards.render(a, b, out, tick / 36.); };
  const auto at = [&](int x, int y) { return readColor(out, (y * width + x) * 4); };

  render(18);
  const Frame cut = out;
  constexpr float rim[] = {113, 127, 169, 170, 237};
  for (int i = 0; i < 5; ++i) {
    const Color expected{rim[i], rim[i], rim[i], rim[i]};
    assert(at(78 + i, 96) == expected);
  }

  // The previous frame is redrawn from the current inputs, never kept from an earlier call.
  const Frame clear(a.size());
  cards.render(clear, clear, out, .5);
  assert(out == clear);
  for (const int tick : {18, 17, 18, 21, 18}) {
    render(tick);
    assert(tick != 18 || out == cut);
  }

  // B alternates 100 and 101. The first four columns blend to between 100.46875 and 100.5:
  // the texture unit stores 101, plain rounding stores 100. The last two agree either way.
  for (std::size_t i = 0; i < b.size(); i += 4) {
    const float value = i / 4 % 2 ? 101 : 100;
    storeColor(b, i, {value, value, value, 255});
  }
  render(21);
  const auto gray = [](float value) { return Color{value, value, value, 255}; };
  for (const int x : {76, 82, 139, 196}) assert(at(x, 72) == gray(101));
  assert(at(100, 72) == gray(101) && at(128, 72) == gray(100));
}

// Below full opacity the FXAA adjustment layer interpolates alpha and straight RGB separately.
static void checkRim() {
  constexpr int width = 256, height = 144;
  Frame a(width * height * 4), b(a.size()), out(a.size());
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180, 20, 0, 255});
    storeColor(b, i, {0, 20, 200, 255});
  }
  ae::ForwardCards cards(width, height, 1. / 36);
  cards.render(a, b, out, 8 / 36.);
  const auto at = [&](int x, int y) { return readColor(out, (y * width + x) * 4); };
  const auto white = [](float rgb, float alpha) { return Color{rgb, rgb, rgb, alpha}; };

  // Either mix gives these: a clear pixel, the opaque white rim, and an opaque picture edge.
  const Color picture{184, 31, 12, 255};
  assert(at(87, 78) == white(0, 0));
  assert(at(89, 78) == white(251, 251));
  assert(at(92, 78) == picture);

  // On clear pixels outside the rim, FXAA leaves white at alpha 116 and 91. Opacity 8/9 scales
  // alpha once and RGB twice: 116 becomes 103.1 and 91.7. A premultiplied mix keeps RGB at 103.
  assert(at(88, 78) == white(92, 103));
  assert(at(87, 77) == white(72, 81));
}

// The 8-to-9 step puts the first half-texel tap at the quarter-gradient threshold.
static void checkDarkEdge() {
  const Sampler image(65, 3);
  Frame input(image.width * image.height * 4), out(input.size());
  for (std::size_t i = image.width; i < image.width * image.height; ++i) {
    const float gray = i % image.width < 33 ? 8 : 9;
    storeColor(input, 4 * i, {gray, gray, gray, 255});
  }
  ae::fxaa(image, input, out);
  assert(readColor(out, 4 * 32) == (Color{0, 0, 0, 14}));
  assert(out[4 * 25 + 3] == 13 && out[4 * 33 + 3] == 12);
  std::fill(input.begin(), input.end(), 0);
  ae::fxaa(image, input, out);
  assert(out == input);
}

static void checkDiagonalPadding() {
  float x = 1.f - 1.e-6f, y = .8f;
  ae::undoLocalPadding(x, y);
  assert(x > 1 && y < .8f);
  double u = 1.e-6, v = .2;
  ae::undoLocalPadding(u, v);
  assert(u < 0 && v > .2);
}

int main() {
  checkDiagonalPadding();
  constexpr int width = 320, height = 180, pixels = width * height;
  ae::ForwardCards cards(width, height, 1. / 40);
  Frame a(pixels * 4), b(a.size()), out(a.size());
  for (int i = 0; i < pixels; ++i) {
    storeColor(a, 4 * i, {180, 20, 0, 255});
    storeColor(b, 4 * i, {0, 20, 200, 255});
  }
  auto check = [&](int tick, Color reference) {
    cards.render(a, b, out, tick / 40.);
    for (int k = 0; k < 4; ++k) {
      int sum = 0;
      for (int i = k; i < pixels * 4; i += 4) sum += out[i];
      assert(std::abs(double(sum) / pixels - reference[k]) < .25);
    }
  };
  auto at = [&](int x) { return readColor(out, (90 * width + x) * 4); };
  check(4, {74.61f, 16.428f, 9.157f, 101.915f});
  check(16, {14.048f, 5.242f, 12.808f, 31.083f});
  assert(at(160) == readColor(a, 0) && at(100) == readColor(b, 0));
  check(18, {5.945f, 6.694f, 23.43f, 30.381f});
  assert(at(160) == readColor(b, 0) && at(200) == readColor(a, 0));
  check(20, {6.594f, 8.796f, 28.618f, 34.675f});
  const Frame atCut = out;
  assert(at(100)[0] == 255 && at(100)[3] == 255);
  check(22, {7.808f, 12.015f, 49.899f, 61.491f});
  cards.render(a, b, out, .75);
  assert(out == b);
  cards.render(a, b, out, 0);
  assert(out == a);
  cards.render(a, b, out, .5);
  assert(out == atCut);
  ae::ForwardCards slower(width, height, 1. / 20);
  slower.render(a, b, out, .5);
  assert(out != atCut);
  std::fill(a.begin(), a.end(), 0);
  std::fill(b.begin(), b.end(), 0);
  cards.render(a, b, out, .4);
  assert(out == a);
  checkCut();
  checkRim();
  checkDarkEdge();
}
"""


class ForwardCardTests(unittest.TestCase):
    def run_probe(self, *flags):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "cards-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 *flags, "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=30)

    def test_projection_depth_order_and_seek_at_cut(self):
        self.run_probe()

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_metal_cards_and_cut_fxaa(self):
        root = Path(__file__).resolve().parent
        self.run_probe("-DQCUT_METAL_AE_WINDOW", "-DQCUT_METAL_FXAA", "-fobjc-arc",
                       "-framework", "Metal", "-framework", "Foundation",
                       root / "ae-window-metal.mm", root / "ae-fxaa-metal.mm")


if __name__ == "__main__":
    unittest.main()
