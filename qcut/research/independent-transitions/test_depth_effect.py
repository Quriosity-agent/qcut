"""Run the projected transitions on synthetic inputs, without any external packages."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "depth-effect.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void check(std::string_view id, Color quarter, Color middle, Color late, bool straight) {
  constexpr unsigned pixels = 320 * 180;
  Frame a(4 * pixels), b(a.size()), result(a.size());
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180, 20, 0, 255});
    storeColor(b, i, {0, 20, 200, 255});
  }

  assert(DepthEffect::supports(id));
  DepthEffect effect(320, 180, id);
  auto verify = [&](double p, Color expected) {
    effect.render(a, b, result, p);
    for (unsigned k = 0; k < 4; ++k) {
      unsigned sum = 0;
      for (std::size_t j = k; j < result.size(); j += 4) sum += result[j];
      assert(std::abs(double(sum) / pixels - expected[k]) < .08);
    }
  };
  verify(.5, middle);
  const auto first = result;
  verify(.75, late);
  verify(.25, quarter);

  for (std::size_t i = 3; i < a.size(); i += 4) a[i] = b[i] = 32;
  effect.render(a, b, result, .25);
  assert((result[(90 * 320 + 160) * 4 + 3] < 255) == straight);
  effect.render(a, b, result, 0);
  assert(result == a);
  effect.render(a, b, result, 1);
  assert(result == b);
  for (std::size_t i = 3; i < a.size(); i += 4) a[i] = b[i] = 255;
  effect.render(a, b, result, .5);
  assert(result == first);
}

void checkFoldSamples() {
  constexpr int n = 1024;
  Frame a(n * n * 4), b(a.size()), out(a.size());
  for (int y = 0; y < n; ++y) {
    for (int x = 0; x < n; ++x) {
      const auto i = 4 * (y * n + x);
      a[i] = a[i + 3] = b[i + 2] = b[i + 3] = 255;
      a[i + 1] = b[i + 1] = (61 * x + 17 * y) % 256;
      a[i + 2] = y / 4;
    }
  }
  DepthEffect fold(n, n, "book-unfold");
  fold.render(a, b, out, 12. / 48);
  // The two sides of the hinge exercise different filtering and gain order.
  const auto incoming = 4 * (218 * n + 512);
  assert(out[incoming + 2] == 255 && std::abs(out[incoming + 1] - 84) <= 1);
  assert(out[4 * 5] == 254 && out[4 * 5 + 1] == 111);
  fold.render(a, b, out, 14. / 48);
  assert(std::abs(out[4 * (42 * n + 515) + 1] - 70) <= 1);
}

int main() {
  checkFoldSamples();
  // Native mean RGBA at frames 10, 20 and 30 of the 41-frame solid-color probe.
  check("book-unfold", {179, 20, 0, 255}, {1.464f, 14.963f, 147.542f, 255},
        {0, 20, 200, 255}, false);
  check("card-push", {180, 20, 0, 255}, {0, .082f, .824f, 255},
        {0, 16.405f, 164.052f, 255}, true);
  check("square-tumble", {142.313f, 20, 41.875f, 255}, {110.667f, 20, 77.036f, 255},
        {21.336f, 20, 176.293f, 255}, false);
  check("box-open", {105.881f, 12.8f, 10.354f, 255}, {51.45f, 8.917f, 32, 255},
        {120.943f, 20, 65.623f, 255}, true);
  assert(!DepthEffect::supports("nonexistent"));
  try {
    DepthEffect invalid(4, 4, "nonexistent");
    assert(false);
  } catch (const std::invalid_argument&) {}
}
"""


class DepthTransitionTests(unittest.TestCase):
    def test_camera_coverage_alpha_and_seeks(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "depth-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
