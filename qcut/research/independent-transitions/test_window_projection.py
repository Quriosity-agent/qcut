"""Native silhouette regression checks for the five-panel orbit."""

from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#import <Metal/Metal.h>
#include "window-effect.hpp"
#include <cassert>

using namespace qcut::transitions;

void check(int w, int h, int expected, int tolerance) {
  std::vector<std::uint8_t> a(4 * w * h, 255), b(a.size(), 255), out(a.size());
  ae::PanelRenderer renderer;
  ae::OrbitPanel panel{{0, 0}, .5f, 0, 0, false, false};
  assert(renderer.render(Sampler(w, h), a, b, out, {&panel, 1}));

  WindowEffect effect(w, h, "window-surround");
  effect.render(a, b, out, .9);
  int covered = 0;
  for (std::size_t j = 3; j < out.size(); j += 4) covered += out[j] > 127;
  assert(std::abs(covered - expected) <= tolerance);
  const auto saved = out;
  effect.render(a, b, out, .3);
  assert(out != saved);
  effect.render(a, b, out, .9);
  assert(out == saved);
}

int main() {
  if (!MTLCreateSystemDefaultDevice()) return 77;
  // Opaque native reference at 90%. Allow isolated rounding differences, not missing scanlines.
  check(640, 360, 133307, 8);
  check(1080, 1920, 1195987, 20);
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class WindowProjectionTests(unittest.TestCase):
    def test_silhouette_and_repeated_seek(self):
        root = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as temp:
            binary = Path(temp) / "projection"
            subprocess.run(
                [
                    "clang++", "-std=c++20", "-O3", "-Wall", "-Wextra", "-Werror",
                    "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                    "-DQCUT_METAL_AE_WINDOW", "-I", root, root / "ae-window-metal.mm",
                    "-x", "objective-c++", "-", "-o", binary,
                ],
                input=PROBE, text=True, check=True,
            )
            result = subprocess.run([binary])
            if result.returncode == 77:
                self.skipTest("No Metal device")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
