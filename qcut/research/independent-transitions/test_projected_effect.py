"""Check projected effects against synthetic calibration renders from the native bridge."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#import <Metal/Metal.h>
#include "projected-effect.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void check(std::string_view id, Color early, Color middle, Color late) {
  constexpr unsigned width = 160, height = 90;
  Frame a(4 * width * height), b(a.size()), out(a.size());
  for (unsigned y = 0; y < height; ++y) {
    for (unsigned x = 0; x < width; ++x) {
      const auto i = (y * width + x) * 4;
      a[i] = x + 3 * y;
      a[i + 1] = 7 * x + y;
      a[i + 2] = 13 * y + 15;
      a[i + 3] = 96 + (x + y) % 160;
      b[i] = 5 * y + x;
      b[i + 1] = 5 * x + 17;
      b[i + 2] = x + 3 * y;
      b[i + 3] = 64 + (x + 3 * y) % 192;
    }
  }
  assert(ProjectedEffect::supports(id));
  ProjectedEffect effect(width, height, id);
  auto verify = [&](double p, Color expected) {
    effect.render(a, b, out, p);
    for (unsigned k = 0; k < 4; ++k) {
      unsigned sum = 0;
      for (std::size_t i = k; i < out.size(); i += 4) sum += out[i];
      assert(std::abs(sum / double(width * height) - expected[k]) < .12);
    }
  };
  verify(.5, middle);
  const auto first = out;
  verify(.65, late);
  verify(.35, early);
  effect.render(a, b, out, 0);
  assert(out == a);
  effect.render(a, b, out, 1);
  assert(out == b);
  effect.render(b, a, out, .5);
  assert(out != first);
  effect.render(a, b, out, .5);
  assert(out == first);
}

int main() {
  assert(!ProjectedEffect::supports("unsupported"));
  try {
    ProjectedEffect invalid(3, 2, "unsupported");
    assert(false);
  } catch (const std::invalid_argument&) {}
  @autoreleasepool {
    if (!MTLCreateSystemDefaultDevice()) return 77;
  }
  // Mean RGBA at frames 14, 20 and 26 of a 41-frame window with partially transparent inputs.
  check("pulse-sparks", {167.361f, 157.851f, 160.523f, 244.082f},
        {173.957f, 150.813f, 164.673f, 244.667f}, {187.371f, 160.488f, 158.008f, 244.197f});
  check("neon-shards", {165.756f, 157.321f, 154.288f, 243.742f},
        {230.857f, 223.254f, 241.573f, 243.624f}, {189.694f, 168.009f, 162.837f, 243.506f});
  check("stripe-scatter", {172.121f, 160.074f, 158.306f, 243.690f},
        {181.632f, 160.872f, 154.944f, 243.670f}, {189.280f, 165.487f, 155.877f, 243.683f});
  check("prism-scatter", {166.678f, 162.179f, 157.058f, 243.508f},
        {168.546f, 163.361f, 156.526f, 244.186f}, {173.035f, 167.070f, 154.771f, 243.968f});
  check("ice-burst", {178.457f, 187.175f, 198.567f, 249.556f},
        {191.305f, 213.650f, 231.656f, 249.629f}, {185.298f, 199.724f, 217.822f, 249.532f});
  check("heart-spray", {170.391f, 165.689f, 166.810f, 249.428f},
        {188.000f, 166.996f, 155.567f, 249.680f}, {189.843f, 166.609f, 155.788f, 249.513f});
  check("spring-fade", {172.561f, 163.105f, 157.614f, 243.455f},
        {179.118f, 164.226f, 157.203f, 243.603f}, {185.156f, 165.479f, 156.620f, 243.702f});
  check("mist-reveal", {171.514f, 164.963f, 161.503f, 243.640f},
        {175.442f, 165.698f, 158.785f, 243.454f}, {187.239f, 166.390f, 156.682f, 243.612f});
  check("charred-split", {189.829f, 164.590f, 152.256f, 246.753f},
        {189.845f, 166.604f, 155.790f, 243.595f}, {189.854f, 166.603f, 155.789f, 243.595f});
  check("glitch-bands", {183.715f, 174.688f, 169.697f, 243.811f},
        {190.309f, 176.031f, 169.779f, 243.282f}, {193.317f, 176.324f, 168.343f, 243.644f});
  check("glitch-tiles", {158.068f, 160.563f, 159.327f, 245.647f},
        {168.682f, 160.382f, 154.949f, 243.939f}, {181.683f, 162.963f, 153.915f, 247.595f});
  check("stripe-offset", {170.221f, 162.171f, 157.675f, 243.657f},
        {178.813f, 164.179f, 156.301f, 243.612f}, {187.961f, 166.173f, 155.567f, 243.598f});
  check("ripple-left", {170.200f, 161.547f, 155.536f, 243.788f},
        {175.760f, 165.303f, 158.123f, 244.513f}, {187.247f, 168.544f, 157.469f, 244.099f});
  check("neon-pulse", {171.540f, 172.955f, 171.596f, 255.000f},
        {193.918f, 170.956f, 159.728f, 255.000f}, {193.919f, 170.955f, 159.729f, 255.000f});
  check("soft-wipe", {188.861f, 174.708f, 163.688f, 245.496f},
        {199.230f, 177.370f, 159.365f, 245.496f}, {197.857f, 178.356f, 164.285f, 245.496f});
  check("rose-rings", {168.495f, 162.665f, 159.289f, 249.520f},
        {213.302f, 196.121f, 199.092f, 253.127f}, {190.353f, 167.477f, 156.136f, 249.637f});
  check("spiral-push", {172.861f, 161.275f, 159.247f, 249.481f},
        {178.686f, 163.715f, 153.619f, 249.599f}, {185.433f, 167.777f, 157.942f, 249.494f});
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class ProjectedEffectTests(unittest.TestCase):
    def test_native_means_and_seek_order(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        root = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "projected"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                 "-I", root, root / "projected-metal.mm", "-x", "objective-c++",
                 "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            result = subprocess.run([binary], timeout=30)
            if result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
