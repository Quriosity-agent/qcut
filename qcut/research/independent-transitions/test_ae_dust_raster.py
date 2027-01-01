"""Dust particles are drawn like GPU quads, whose corners snap to 1/256 pixel."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#define QCUT_METAL_PARTICLES
#include "ae-dust.hpp"
#include <cassert>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;
using Frame = std::vector<std::uint8_t>;

// Lengths are in steps of 1/256 pixel. Pixel n has its center at step 256 n + 128.
constexpr int center(int pixel) { return 256 * pixel + 128; }

// One axis of a sprite between the corners that a GPU uses. The real corners lie a part of a step
// beside them and snap back. They keep clear of half a step, so no case depends on how a tie goes.
struct Axis {
  int low, high;
  double beside = 0;

  float middle() const { return float((low + high + 2 * beside) / 512); }
  float size() const { return float((high - low) / 256.); }
  bool coversColumn(int x) const { return low <= center(x) && center(x) < high; }
  bool coversRow(int y) const { return low < center(y) && center(y) <= high; }
  // From 0 at the low corner to 1 at the high one.
  double place(int pixel) const { return double(center(pixel) - low) / (high - low); }
  void check() const {
    assert(std::abs((middle() - size() / 2.) * 256 - low) < .45);
    assert(std::abs((middle() + size() / 2.) * 256 - high) < .45);
  }
};

// Red grows from column to column and green from row to row, so they show where a sprite is read.
struct Paint {
  int red, green, across = 0, down = 0;
  std::array<double, 4> at(double column, double row) const {
    return {red + across * column, green + down * row, 91, 255};
  }
};

// The part of the source that a sprite shows.
struct Cell { int column = 0, row = 0, columns = 1, rows = 1; };

// Levels keep clear of half a byte for the same reason.
int byte(double level) {
  assert(std::abs(level - std::floor(level) - .5) > .1);
  return int(level + .5);
}

bool matches(const Sampler& image, const Paint& paint, Axis x, Axis y, float opacity = 1,
             Cell cell = {}) {
  x.check();
  y.check();
  const int w = image.width, h = image.height;
  Frame source, expected;
  for (int j = 0; j < h; ++j)
    for (int i = 0; i < w; ++i)
      for (double level : paint.at(i, j)) source.push_back(int(level));
  Frame out(source.size());
  const UV middle{(cell.column + .5f) / cell.columns, (cell.row + .5f) / cell.rows};
  Dust::Sprite{middle, Dust::snap(x.middle() - x.size() / 2), Dust::snap(x.middle() + x.size() / 2),
               -Dust::snap(-y.middle() + y.size() / 2), -Dust::snap(-y.middle() - y.size() / 2), opacity}.draw(
      image, source, out, cell.columns, cell.rows);
  for (int j = 0; j < h; ++j)
    for (int i = 0; i < w; ++i) {
      if (!x.coversColumn(i) || !y.coversRow(j)) {
        expected.insert(expected.end(), 4, 0);
        continue;
      }
      const double u = x.place(i), v = y.place(j);
      const double t = std::clamp((std::hypot(u - .5, v - .5) - .45) / .05, 0., 1.);
      const double fade = t * t * (3 - 2 * t) * std::min(1., 20 * (1. - opacity));
      const double weight = opacity * (1 - fade);
      const double column = std::clamp((cell.column + u) / cell.columns * w - .5, 0., w - 1.);
      const double row = std::clamp((cell.row + v) / cell.rows * h - .5, 0., h - 1.);
      const auto color = paint.at(column, row);
      // Alpha is blended by itself like the colors, so it takes the weight twice.
      for (int k = 0; k < 4; ++k)
        expected.push_back(byte(color[k] * weight * (k == 3 ? weight : 1)));
    }
  return out == expected;
}

// Pixel-center ties on horizontal and vertical seams have opposite ownership.
void sharedEdges() {
  const Axis first{center(1), center(3)}, second{center(3), center(5)};
  assert(!first.coversColumn(3) && second.coversColumn(3));
  assert(first.coversRow(3) && !second.coversRow(3));
  const Sampler image{7, 7};
  const Paint flat{231, 135};
  for (Axis x : {first, second})
    for (Axis y : {first, second}) assert(matches(image, flat, x, y));
}

void coveredPixels(const Sampler& image) {
  const Paint flat{231, 135};
  const int right = 256 * image.width, bottom = 256 * image.height;
  for (int from : {-1, 0, 1})
    for (int to : {-1, 0, 1})
      for (int pixels : {0, 1, 3})
        for (double beside : {-.4, 0., .4}) {
          const Axis edges{center(4) + from, center(4 + pixels) + to, beside};
          if (edges.low >= edges.high) continue;
          assert(matches(image, flat, edges, {300, 1500}));
          assert(matches(image, flat, {300, 1500}, edges));
        }
  // Cut by each border, and outside.
  for (const auto& [x, y] : {std::pair<Axis, Axis>{{-300, 1000}, {-700, 641}},
                             {{right - 500, right + 300}, {bottom - 641, bottom + 9}},
                             {{-300, -10}, {300, 1500}}, {{300, 1500}, {bottom + 1, bottom + 700}}})
    assert(matches(image, flat, x, y));
}

// Tiny sprites spread the source over a few steps, which makes a shift of the corners visible.
void sourceCoordinates(const Sampler& image) {
  const bool wide = image.width > image.height;
  const Paint ramp{20, 20, wide ? 10 : 16, wide ? 16 : 10};
  const std::pair<int, int> spans[] = {{3, 4}, {4, 3}, {2, 7}, {3, 6}, {6, 3}, {7, 2}};
  for (const auto& [left, right] : spans)
    for (const auto& [above, below] : spans)
      for (double beside : {-.4, .4})
        for (const Cell& cell : {Cell{}, wide ? Cell{1, 1, 3, 2} : Cell{1, 1, 2, 3}})
          assert(matches(image, ramp, {center(5) - left, center(5) + right, beside},
                         {center(7) - above, center(7) + below, -beside}, 1, cell));
}

// Particles of 136 steps, about as in a frame of 256 x 144. Below full opacity their rim is soft.
void softEdges(const Sampler& image) {
  const Paint flat{231, 135};
  const int lastColumn = image.width - 1, lastRow = image.height - 1;
  const auto place = [](int pixel, int before, double beside) {
    return Axis{center(pixel) - before, center(pixel) - before + 136, beside};
  };
  for (float opacity : {.9f, .98f})
    for (double beside : {-.4, .4}) {
      const auto seen = [&](Axis x, Axis y) { return matches(image, flat, x, y, opacity); };
      assert(seen(place(5, 3, beside), place(6, 68, 0)));
      assert(seen(place(5, 68, 0), place(6, 133, beside)));
      assert(seen(place(5, 23, beside), place(6, 23, beside)));
      // Cut by each border.
      assert(seen(place(0, 132, beside), place(6, 68, 0)));
      assert(seen(place(lastColumn, 4, beside), place(6, 68, 0)));
      assert(seen(place(5, 68, 0), place(0, 132, beside)));
      assert(seen(place(5, 68, 0), place(lastRow, 4, beside)));
    }
}

namespace qcut::transitions::ae {
static bool gpuReady;
static int attempts;
bool metalDustField(Output out) {
  ++attempts;
  std::fill(out.begin(), out.end(), 42);
  return gpuReady;
}
}

void foldedOctaves() {
  const qcut::transitions::ae::RasterGrid raster(Sampler{256, 256});
  constexpr float ratio = 100.f * (1.f / 56);
  for (int octave : {0, 1, 3, 7}) {
    Turbulence::Axis axis(256, 720, 1, octave, false, 1, 0, &raster);
    for (int i = 0; i < 256; ++i) {
      float p = (i + .5f) / 256 - 10;
      for (int level = 1; level < octave; ++level)
        p = ((p - .5f) + .5f) * ratio;
      if (octave) p = (p - .5f) + .5f;
      const float coordinate = p * (octave ? 7.2f * ratio : 7.2f);
      const auto cell = axis.cells[i];
      assert(axis.coordinates[cell.index] == std::floor(coordinate));
      assert(cell.fraction == coordinate - std::floor(coordinate));
    }
  }
}

void unavailableGpu() {
  gpuReady = true;
  const Dust::Noise ready;
  assert(ready.data == Frame(ready.data.size(), 42));
  gpuReady = false;
  const Dust::Noise fallback;
  Frame expected(fallback.data.size());
  Turbulence field{1, 0, 1, 1, false, 8};
  field.accumulation = Turbulence::Accumulation::Unit;
  field.displacement(fallback.plane, expected, Dust::gradient, true);
  assert(attempts == 2 && expected != ready.data && expected == fallback.data);
}

void tileSeams() {
  Dust::Noise noise;
  std::fill(noise.data.begin(), noise.data.end(), 0);
  const int end = Dust::Noise::side - 1;
  const auto set = [&](int x, int y, int red) {
    noise.data[4 * (y * Dust::Noise::side + x)] = red;
  };
  set(0, 0, 20);
  set(end, 0, 100);
  set(0, end, 140);
  set(end, end, 180);
  const float half = .5f / Dust::Noise::side;
  for (float edge : {0.f, 1.f}) {
    assert(noise.lookup({edge, half})[0] == 60);
    assert(noise.lookup({half, edge})[0] == 80);
    assert(noise.lookup({edge, edge})[0] == 110);
  }
  assert(noise.lookup({half / 2, half})[0] == 40);
  assert(noise.lookup({half, half})[0] == 20);
  assert(Dust::sample(noise.plane, noise.data, {0, 0})[0] == 20);
}

int main() {
  assert(Dust::snap(.5f + 1.f / 512) == .5f + 1.f / 256);
  assert(-Dust::snap(-.5f - 1.f / 512) == .5f);
  // The angle changes if the Y bias is added after the jitter.
  const auto gradient = Dust::gradient(-70, -65, 3.11f, 0);
  assert(std::abs(gradient[0] - 0.780197978f) < 2e-6f);
  assert(std::abs(gradient[1] + 0.346740693f) < 2e-6f);
  foldedOctaves();
  unavailableGpu();
  tileSeams();
  sharedEdges();
  for (const Sampler& image : {Sampler{24, 14}, Sampler{14, 24}}) {
    coveredPixels(image);
    sourceCoordinates(image);
    softEdges(image);
  }
}
"""


class DustRasterTests(unittest.TestCase):
    def test_coverage_source_coordinates_and_soft_edges(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "dust-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-fno-access-control",  # Sprite is private.
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
