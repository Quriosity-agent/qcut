"""Synthetic plate, seek, and compositing checks without external transition packages."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "ae-wave.hpp"
#include <cassert>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;
using Frame = std::vector<std::uint8_t>;

template<class F>
void invalid(F operation) {
  try {
    operation();
    assert(false);
  } catch (const std::invalid_argument&) {}
}

void checkDisplacement() {
  const Sampler portrait(4, 9);
  Frame pixels(4 * portrait.width * portrait.height);
  for (std::size_t i = 0; i < pixels.size(); i += 4) {
    pixels[i] = i / 4 % portrait.width;
    pixels[i + 1] = i / 4 / portrait.width;
    pixels[i + 3] = 255;
  }
  const Color map{0, 255, 128, 255};
  const auto center = displace(portrait, pixels, map, 1.5f, 4.5f, .25f, .5f);
  assert(center[0] == 2 && center[1] == 2);
  const auto corner = displace(portrait, pixels, map, 3.5f, .5f, .5f, .5f);
  assert(corner[0] == 2 && corner[1] == 1);

  // Both axes land halfway between texels, with ties toward mid-gray.
  const Sampler square(2, 2);
  const Frame checker{0, 129, 254, 255, 1, 130, 255, 255,
                      1, 130, 255, 255, 0, 129, 254, 255};
  const Color expected{1, 129, 254, 255};
  assert(displace(square, checker, map, .5f, .5f, .25f, 0) == expected);
  assert(displace(square, checker, map, .5f, .5f, 0, -.25f) == expected);
}

void checkCompositing() {
  const Color base{96, 64, 32, 128}, plate{64, 128, 192, 255};
  for (auto blend : {WaveBlend::Multiply, WaveBlend::SoftLight, WaveBlend::Overlay}) {
    assert(blendPlate(base, plate, blend, 0) == base);
    assert(quantize(blendPlate({}, plate, blend, 1)) == plate);
    assert(blendPlate(base, plate, blend, .5f)[3] == 191.5f);
  }
  assert(std::abs(softLight(.125f, 1) - .34375f) < 1e-6f);
  assert(softLight(.25f, 1) == .5f);
  assert(softLight(.5f, 0) == .25f);
}

void checkProfiles() {
  const Sampler image(37, 21);
  Frame a(4 * image.width * image.height), b(a), plate(a), out(a);
  for (std::size_t i = 0; i < a.size(); i += 4) {
    const int x = i / 4 % image.width, y = i / 4 / image.width;
    a[i] = 6 * x;
    a[i + 1] = 12 * y;
    a[i + 2] = 72;
    b[i] = 96;
    b[i + 1] = 245 - 12 * y;
    b[i + 2] = 240 - 6 * x;
    a[i + 3] = b[i + 3] = plate[i + 3] = 255;
    plate[i] = 2 * x + 8 * y;
    plate[i + 1] = 49 + 5 * x;
    plate[i + 2] = 53 + 9 * y;
  }
  WaveEffect effect;
  const auto check = [&](std::string_view mode, double time, Color expected) {
    effect.render(image, a, b, plate, out, time, mode);
    const auto actual = readColor(out, 4 * (37 * 8 + 20));
    for (int c = 0; c < 4; ++c) assert(std::abs(actual[c] - expected[c]) <= 3);
  };
  check("caustics", .75, {110, 185, 135, 255});
  const auto initial = out;
  check("water", .75, {85, 172, 67, 255});
  check("smoke", 1.05, {149, 232, 206, 255});
  check("fire", 1.05, {154, 223, 198, 255});
  check("fire", 1.4, {79, 126, 102, 197});
  check("smoke", 1.4, {102, 161, 132, 255});
  Frame clear(4), result(4, 255);
  effect.render(Sampler(1, 1), clear, clear, clear, result, .75, "water");
  assert(result == clear);
  check("caustics", .75, {110, 185, 135, 255});
  assert(out == initial);
  invalid([&] { effect.render(image, a, b, plate, out, 0, "unknown"); });
  invalid([&] { GaussianBlur::matte(image, 60, -1); });
  invalid([&] { GaussianBlur::matte(image, 60, 2); });
  invalid([&] { GaussianBlur::matte(image, 60, NAN); });
}

int main() {
  checkDisplacement();
  checkCompositing();
  checkProfiles();
}
"""


class WaveTests(unittest.TestCase):
    def test_wave_renderer(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as folder:
            binary = Path(folder) / "wave"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", ROOT, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
