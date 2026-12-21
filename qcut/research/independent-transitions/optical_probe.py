"""Shared Metal compiler and generated gradient harness for optical regressions."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


MAIN = r"""
#import <Metal/Metal.h>
#include "@header@"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

int main() {
  @autoreleasepool {
    if (!MTLCreateSystemDefaultDevice()) return 77;
  }
"""

GRADIENT = r"""
  constexpr unsigned width = 128, height = 72;
  Frame left(4 * width * height), right(left.size()), out(left.size());
  for (unsigned y = 0; y < height; ++y) {
    for (unsigned x = 0; x < width; ++x) {
      const auto i = 4 * (y * width + x);
      left[i] = (x + 3 * y) % 256;
      left[i + 1] = (7 * x + y) % 256;
      left[i + 2] = (13 * y + 15) % 256;
      left[i + 3] = 96 + (x + y) % 160;
      right[i] = (5 * y + x) % 256;
      right[i + 1] = (5 * x + 17) % 256;
      right[i + 2] = (x + y * 3) % 256;
      right[i + 3] = 64 + (x + 3 * y) % 192;
    }
  }
  auto verify = [&](auto& effect, int index, Color mean, Color sample) {
    effect.render(left, right, out, index / 40.);
    for (unsigned k = 0; k < 4; ++k) {
      unsigned sum = 0;
      for (std::size_t i = k; i < out.size(); i += 4) sum += out[i];
      assert(std::abs(sum / double(width * height) - mean[k]) < .1);
      assert(std::abs(out[4 * (48 * width + 15) + k] - sample[k]) <= 2);
    }
  };
"""

REPLAY = r"""
  for (auto* effect : {&first, &second}) {
    effect->render(left, right, out, .3);
    Frame saved = out;
    effect->render(left, right, out, .8);
    effect->render(left, right, out, .3);
    assert(saved == out);
    effect->render(left, right, out, 1);
    assert(out == right);
    effect->render(left, right, out, 0);
    assert(out == left);
  }
"""


def run_optical_probe(*, stem, body, gradient=False, header=None):
    source = MAIN.replace("@header@", f"{header or stem}.hpp")
    source += GRADIENT + body + REPLAY if gradient else body
    source += "\n}\n"
    root = Path(__file__).resolve().parent
    compiler = shlex.split(os.environ.get("CXX") or "c++")
    with tempfile.TemporaryDirectory() as directory:
        binary = Path(directory) / stem
        subprocess.run(
            [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
             "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
             "-I", root, root / f"{stem}-metal.mm", "-x", "objective-c++",
             "-", "-o", binary],
            input=source, text=True, check=True, timeout=90,
        )
        result = subprocess.run([binary], timeout=90)
        if result.returncode == 77:
            raise unittest.SkipTest("Metal device unavailable")
        result.check_returncode()
