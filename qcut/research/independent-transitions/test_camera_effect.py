"""Self-contained camera scene probes using synthetic RGBA frames."""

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
using Frame = std::vector<std::uint8_t>;

void check(std::string_view id, Color quarter, Color middle, Color late) {
  constexpr unsigned pixels = 320 * 180;
  Frame a(4 * pixels), b(a.size()), output(a.size());
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180, 20, 0, 255});
    storeColor(b, i, {0, 20, 200, 255});
  }
  assert(CameraEffect::supports(id));
  CameraEffect effect(320, 180, id);
  auto verify = [&](double p, Color expected) {
    effect.render(a, b, output, p);
    for (unsigned k = 0; k < 4; ++k) {
      unsigned sum = 0;
      for (std::size_t j = k; j < output.size(); j += 4) sum += output[j];
      assert(std::abs(double(sum) / pixels - expected[k]) < .08);
    }
  };
  verify(.5, middle);
  const auto first = output;
  verify(.75, late);
  verify(.25, quarter);
  for (std::size_t i = 3; i < a.size(); i += 4) {
    a[i] = 42;
    b[i] = 70;
  }
  effect.render(a, b, output, .5);
  assert(first != output);
  effect.render(a, b, output, 0);
  assert(output == a);
  effect.render(a, b, output, 1);
  assert(output == b);
  for (std::size_t i = 3; i < a.size(); i += 4) a[i] = b[i] = 255;
  effect.render(a, b, output, .5);
  assert(first == output);
}

void tileMask() {
  using namespace qcut::transitions::depth;
  Scene scene({0, 0, 10}, Composite::Replace, 0);
  const Frame a{200, 0, 0, 240}, b{20, 150, 80, 100};
  for (int i = 0; i < 63; ++i) scene.add(a, {0, 0, -1}, X * 5, Y * 5);
  scene.add(b, {0, 0, 1}, X * 5, Y * 5);
  Frame buffer, result(4);
  scene.draw(Sampler(1, 1), result, buffer, false);
  assert(result == b);
  try {
    scene.add(a, {}, X, Y);
    assert(false);
  } catch (const std::length_error&) {}
}

int main() {
  // Mean RGBA from the 41-frame native solid-color probe, sampled at frames 10, 20 and 30.
  check("camera-shutters", {162.75f, 19.34f, 12.432f, 255},
        {107.564f, 19.294f, 73.528f, 255}, {5.281f, 14.9f, 143.107f, 255});
  check("camera-blinds", {114.09f, 14.819f, 21.487f, 255},
        {45, 20, 150, 255}, {0, 20, 200, 255});
  check("camera-crane", {62.271f, 6.919f, 0, 88.217f},
        {1.834f, 3.057f, 28.578f, 38.97f}, {0, 4.11f, 41.09f, 52.388f});
  check("camera-steps", {176.941f, 19.966f, 3.057f, 254.565f},
        {71.657f, 19.533f, 116.468f, 249.997f}, {0, 19.568f, 195.676f, 249.49f});
  check("camera-orbit", {72.954f, 8.106f, 0.004f, 103.356f},
        {17.647f, 4.018f, 20.57f, 51.227f}, {0, 10.468f, 104.677f, 133.463f});
  check("camera-fly", {130.78f, 16.043f, 15.071f, 204.544f},
        {45.66f, 11.532f, 64.57f, 147.032f}, {2.087f, 15.614f, 153.836f, 199.077f});
  check("camera-roll", {77.494f, 8.616f, 0.751f, 255},
        {0.03f, 4.211f, 42.25f, 255}, {0, 9.034f, 90.34f, 255});
  check("camera-pivot", {115.845f, 14.214f, 12.793f, 181.232f},
        {43.302f, 9.623f, 48.113f, 122.689f}, {13.047f, 15.342f, 139.65f, 195.66f});
  check("camera-voxel", {169.972f, 18.886f, 0, 255},
        {57.2f, 13.374f, 70.196f, 255}, {0, 18.386f, 183.86f, 255});
  check("camera-spring", {57.269f, 13.535f, 71.719f, 255},
        {45.406f, 12.821f, 77.757f, 255}, {44.148f, 13.184f, 82.79f, 255});
  check("camera-slices", {175, 20, 5.556f, 255},
        {90, 20, 100, 255}, {5, 20, 194.444f, 255});
  tileMask();
  assert(!CameraEffect::supports("camera-test"));
  try {
    CameraEffect invalid(8, 8, "camera-test");
    assert(false);
  } catch (const std::invalid_argument&) {}
}
"""


class CameraTransitionTests(unittest.TestCase):
    def test_camera_coverage_depth_and_random_access(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "camera-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
