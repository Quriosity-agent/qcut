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

void screens() {
  constexpr int w = 65, h = 65;
  const Sampler image(w, h);
  std::vector<std::uint8_t> red(4 * w * h), blue(red.size()), out(red.size());
  for (std::size_t i = 0; i < red.size(); i += 4) {
    red[i] = blue[i + 2] = red[i + 3] = blue[i + 3] = 255;
  }
  ae::PanelRenderer renderer;
  ae::ScreenPanel back;
  back.full = 1;
  back.view[0] = back.view[5] = back.view[10] = back.view[15] = 1;
  back.view[14] = -1;
  back.projection = ae::inversePanelProjection(1, 1);
  auto card = back;
  card.full = 0;
  card.second = 1;
  card.crop = {.5f, .5f, .5f, .5f};
  card.transform = {1, 0, 1, 1};
  card.view[0] = -.5f;
  card.view[5] = .5f;
  card.view[2] = .25f;
  const auto draw = [&] {
    std::array panels{back, card};
    assert(renderer.renderScreens(image, red, blue, out, panels));
  };
  const auto at = [&](int x, int y) { return out[4 * (x + w * y) + 2]; };
  draw();
  const auto saved = out;
  assert(at(32, 32) == 255 && at(2, 32) == 0);
  // The back face narrows on the right under perspective.
  assert(at(16, 32) == 255 && at(48, 32) == 0);
  card.view[14] = 1;
  draw();
  assert(out == red);
  card.view[14] = -1;
  draw();
  assert(out == saved);
  auto overlay = card;
  overlay.overlay = 1;
  assert(renderer.renderScreens(image, red, blue, out, {&overlay, 1}));
  assert(at(32, 32) == 255 && out[3] == 0);
  // At this tilt, column 45 lies on the right edge.
  // Expanding before projection puts its pixel centers outside the card.
  assert(at(45, 32) == 255);
  overlay.localPadding = 1;
  overlay.white = 1;
  assert(renderer.renderScreens(image, red, blue, out, {&overlay, 1}));
  assert(at(44, 32) == 255 && at(45, 32) == 0);
  assert(out[4 * (32 * w + 44)] == 255);
  draw();
  assert(out == saved);
  card.full = 1;
  card.reveal = .75f;
  draw();
  assert(at(32, 32) == 64 && at(2, 32) == 0);
  assert(!renderer.renderScreens(image, red, blue, out, {}));
}

void filmEdges() {
  const Sampler size(320, 105);
  std::vector<std::uint8_t> edge(size.width);
  assert(ae::projectedFilmEdge(size, 1280, 421, edge));
  assert(edge[0] && edge[29] && !edge[30] && !edge[31] && edge[32]);
  assert(edge[93] && !edge[94] && !edge[95] && !edge[96]);
  assert(!ae::projectedFilmEdge(Sampler(320, 106), 1280, 421, edge));
  assert(!ae::projectedFilmEdge(size, 1280, 421, {}));
}

int main() {
  if (!MTLCreateSystemDefaultDevice()) return 77;
  // Opaque native reference at 90%. Allow isolated rounding differences, not missing scanlines.
  filmEdges();
  screens();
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
