"""Synthetic RGBA checks for the window compositor and its three timelines."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-animated-window.hpp"
#include "window-effect.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void checkTimeline(std::string_view id, Color early, Color middle, Color late) {
  constexpr int pixels = 320 * 180;
  Frame a(4 * pixels), b(a.size()), output(a.size());
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180, 20, 0, 255});
    storeColor(b, i, {0, 20, 200, 255});
  }
  assert(WindowEffect::supports(id));
  WindowEffect effect(320, 180, id);
  auto verify = [&](double t, Color mean) {
    effect.render(a, b, output, t);
    for (int c = 0; c < 4; ++c) {
      unsigned sum = 0;
      for (std::size_t j = c; j < output.size(); j += 4) sum += output[j];
      assert(std::abs(double(sum) / pixels - mean[c]) < .03);
    }
  };
  verify(.5, middle);
  if (id == "window-slide") assert(output == Frame(output.size()));
  verify(.75, late);
  verify(.25, early);
  const auto first = output;
  for (std::size_t i = 3; i < a.size(); i += 4) a[i] = 50;
  effect.render(a, b, output, .25);
  assert(output != first);
  effect.render(a, b, output, 0);
  assert(output == a);
  effect.render(a, b, output, 1);
  assert(output == b);
  for (std::size_t i = 3; i < a.size(); i += 4) a[i] = 255;
  effect.render(a, b, output, .25);
  assert(output == first);
}

void checkGeometry() {
  const Sampler size(64, 64);
  Frame white(64 * 64 * 4, 255), out(white.size()), scratch;
  const auto alpha = [&](int x, int y) { return out[4 * (y * 64 + x) + 3]; };
  ae::renderWindow(size, white, out, {.5f, .5f, .5f, .25f, 90, 64, 16, .5f, true}, scratch);
  assert(alpha(32, 32) == 128);
  assert(alpha(32, 19) == 128 && alpha(19, 32) == 0);
  assert(alpha(24, 16) == 0 && alpha(39, 47) == 0);
  const auto previous = out;
  ae::renderWindow(size, white, out, {-2, .5f}, scratch);
  ae::renderWindow(size, white, out, {.5f, .5f, 0, 1}, scratch);
  assert(out == previous);
}

void checkRotatedEdge() {
  const Sampler size(256, 144);
  Frame white(256 * 144 * 4, 255), out(white.size()), scratch;
  // The bottom edge lies just above a pixel center. Rounding UV to float admits that pixel.
  ae::WindowPlacement<double> pose{.39975837325, 483. / 1080, .6, .6, -7.9500675201};
  pose.expanded = true;
  ae::renderWindow(size, white, out, pose, scratch);
  const auto alpha = [&](int x, int y) { return out[4 * (y * 256 + x) + 3]; };
  assert(alpha(170, 97) == 255 && alpha(170, 98) == 0);
  pose.cy += 1.e-6;
  ae::renderWindow(size, white, out, pose, scratch);
  assert(alpha(170, 98) == 255 && alpha(170, 99) == 0);
}

void checkPairedPosition() {
  constexpr ae::Easing curve{.71, 0, .29, 1};
  using Key = ae::Segment<1>;
  std::array<Key, 2> x{Key{0, .6, {.4}, {.4}, curve}, Key{.6, 1, {.4}, {-.5}, curve}};
  std::array<Key, 2> y{Key{0, .6, {.2}, {.2}, curve}, Key{.6, 1, {.2}, {.3}, curve}};
  const auto track = ae::pairedWindowCenter(x, y);
  assert(track && !track->segments()[0].path && track->segments()[1].path);
  assert(std::abs(track->at(.4).value()[0] - .4) < 1e-12);
  const auto moving = track->at(.7).value();
  const auto progress = curve.sample((.7 - .6) / .4);
  const ae::Point<2> a{432, 216}, b{-540, 324};
  const auto expected = ae::MotionPath<2>(a, a, b, b).sample(progress);
  for (int i = 0; i < 2; ++i) assert(std::abs(moving[i] * 1080 - expected[i]) < 1e-8);
  assert(std::abs(moving[0] - (.4 - .9 * progress)) > 1e-7);
  y[1].end = 1.1;
  assert(!ae::pairedWindowCenter(x, y));
  y[1].end = 1;
  y[1].easing.y1 = .1;
  assert(!ae::pairedWindowCenter(x, y));
  y[1].easing = curve;
  y[1].hold = true;
  assert(!ae::pairedWindowCenter(x, y));
  x[1].hold = true;
  assert(!ae::pairedWindowCenter(x, y));
  assert(!ae::pairedWindowCenter(x, {}));
  assert(track->at(.7).value() == moving);
}

void checkAspect(int width, int height, float expectedX, float expectedY) {
  Frame red(width * height * 4), blue(red.size()), out(red.size());
  for (std::size_t j = 0; j < red.size(); j += 4) {
    storeColor(red, j, {255, 0, 0, 255});
    storeColor(blue, j, {0, 0, 255, 255});
  }
  WindowEffect effect(width, height, "window-flash");
  effect.render(red, blue, out, .6);
  double sumX = 0, sumY = 0, count = 0;
  for (int y = 0; y < height; ++y) {
    for (int x = 0; x < width; ++x) {
      if (out[(y * width + x) * 4] < 128) continue;
      sumX += x + .5;
      sumY += y + .5;
      ++count;
    }
  }
  assert(count > .08 * width * height && count < .1 * width * height);
  assert(std::abs(sumX / count - expectedX * width) < .6);
  assert(std::abs(sumY / count - expectedY * height) < .6);
}

int main() {
  checkTimeline("window-slide", {108.131f, 12.015f, 0, 153.186f}, {},
                {0, 12.019f, 120.193f, 153.246f});
  checkTimeline("window-surround", {52.869f, 6.588f, 7.111f, 83.963f},
                {44.397f, 7.784f, 28.486f, 99.215f}, {36.369f, 9.041f, 49.989f, 115.259f});
  checkTimeline("window-flash", {217, 137, 127, 255}, {16.578f, 20, 181.582f, 255},
                {15.982f, 20.001f, 182.244f, 255});
  checkGeometry();
  checkRotatedEdge();
  checkPairedPosition();
  checkAspect(320, 180, .17578f, .80556f);
  checkAspect(240, 180, .17969f, .80938f);
  checkAspect(256, 256, .18359f, .81641f);
  checkAspect(180, 240, .19271f, .82031f);
  checkAspect(180, 320, .20833f, .81797f);
  assert(!WindowEffect::supports("window-unknown"));
  try {
    WindowEffect unknown(16, 16, "window-unknown");
    assert(false);
  } catch (const std::invalid_argument&) {}
}
"""


class WindowEffectTests(unittest.TestCase):
    def test_masks_aspect_depth_and_seek(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "window-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
