"""Native silhouette regression checks for the five-panel orbit."""

from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#import <Metal/Metal.h>
#include "window-effect.hpp"
#include "ae-window.hpp"
#include "ae-comic-sheet.hpp"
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

void tiltedCard() {
  constexpr int w = 1920, h = 1080;
  const Sampler image(w, h);
  std::vector<std::uint8_t> front(4 * w * h, 255), back(front.size()), scratch;
  ae::WindowPose pose;
  pose.halfOpen = pose.inner = true;
  pose.width = pose.height = .915165663f;
  pose.yaw = -13.465518f;
  ae::renderWindow(image, front, back, pose, scratch);
  const auto alpha = [&](int x, int y) { return back[4 * (y * w + x) + 3]; };
  // The leading and trailing edges move in opposite directions under yaw.
  assert(alpha(975, 46) == 255 && alpha(975, 45) == 0);
  assert(alpha(1606, 74) == 0 && alpha(1606, 75) == 255);
  assert(alpha(1606, 1005) == 0 && alpha(1606, 1004) == 255);
}

void fractionalCoverage(bool keyed) {
  constexpr int w = 65, h = 65, center = 4 * (w * (h / 2) + w / 2);
  const Sampler image(w, h);
  std::vector<std::uint8_t> front(4 * w * h), back(front.size()), scratch;
  for (std::size_t i = 0; i < back.size(); i += 4) back[i] = back[i + 3] = 255;
  // The sampler sees 1/4 byte of alpha from the neighbouring texel.
  front[center + 1] = 12;
  front[center - 4 + 3] = 1;
  ae::WindowPose pose;
  pose.cx += .25f / w;
  pose.horizontalFov = 39.6;
  pose.videoPlate = !keyed;
  pose.softKey = pose.bottomTexture = keyed;
  ae::renderWindow(image, front, back, pose, scratch);
  assert(back[center] == 255 && back[center + 1] == 9 && back[center + 3] == 255);
  assert(back[0] == 255 && back[3] == 255);

  front[center - 4 + 3] = 0;
  std::fill(back.begin(), back.end(), 0);
  ae::renderWindow(image, front, back, pose, scratch);
  assert(back[center + 1] == 0 && back[center + 3] == 0);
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
  // Negative UVs inside the expanded quad should still mirror. A miss keeps the backing layer.
  auto narrow = card;
  narrow.view[0] = .05f;
  narrow.view[2] = 0;
  narrow.mirror = 1;
  for (unsigned padding : {0u, 1u}) {
    narrow.localPadding = padding;
    std::array panels{back, narrow};
    assert(renderer.renderScreens(image, red, blue, out, panels));
    assert(at(0, 32) == 0 && at(64, 32) == 0 && out[4 * 32 * w] == 255);
    assert(at(27, 32) == 255 && at(32, 32) == 255 && at(37, 32) == 255);
  }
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

void comicPanels() {
  constexpr int w = 256, h = 144;
  const Sampler size(w, h);
  std::vector<std::uint8_t> black(w * h * 4), out(black.size()), white(black.size(), 255);
  for (size_t i = 3; i < black.size(); i += 4) black[i] = 255;
  ae::ComicSheet sheet;
  sheet.draw(size, black, black, out, 1. / 3);
  const auto reference = out;
  // Only three sample centers touch the upper-right matte after projection.
  for (int x = 138; x < 253; ++x) {
    const bool covered = out[4 * (w + x)] < 128;
    assert(covered == (x == 140 || x == 146 || x == 170));
  }
  sheet.draw(size, white, black, out, 1.9);
  assert(out != reference);
  sheet.draw(size, black, black, out, 1. / 3);
  assert(out == reference);
  sheet.draw(Sampler(h, w), black, white, out, .8);
  sheet.draw(size, black, black, out, 1. / 3);
  assert(out == reference);

  const ae::CornerPin square({0, 1}, {1, 1}, {1, 0}, {0, 0});
  assert(square.contains({.5f, .5f}) && !square.contains({-.01f, .5f}));
  assert(!ae::projectedPanelLabels(size, {}, black));
  assert(!ae::projectedPanelLabels(size, {&square, 1}, {}));
  assert(!ae::projectedDotRadius(size, 100, 30, false, {}));
}

int main() {
  if (!MTLCreateSystemDefaultDevice()) return 77;
  // Opaque native reference at 90%. Allow isolated rounding differences, not missing scanlines.
  filmEdges();
  comicPanels();
  tiltedCard();
  fractionalCoverage(false);
  fractionalCoverage(true);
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
