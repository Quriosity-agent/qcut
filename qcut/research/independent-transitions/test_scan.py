"""Stored mix, line shifts and slice rows of the scan effects, without a GPU or reference files."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#define QCUT_METAL_SINE
#include "scan.hpp"
#include <cstdio>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

// Stand-ins for the GPU. The hashes come from the portable sine, here and in the header. The
// interpolated rows are one ULP low in the first half of the target and exact in the second.
bool qcut::transitions::metalSine(std::span<float>) { return false; }
float targetRow(std::size_t i, std::size_t n) {
  const float center = (i + .5f) / n;
  return 2 * i < n ? std::nextafter(center, 0.f) : center;
}
bool qcut::transitions::metalTextureRows(std::span<float> rows, std::size_t) {
  for (std::size_t i = 0; i < rows.size(); ++i) rows[i] = targetRow(i, rows.size());
  return true;
}

Frame noisePlate(std::size_t bytes) {
  Frame plate(bytes);
  unsigned state = 1;
  for (auto& value : plate) value = (state = state * 1664525u + 1013904223u) >> 24;
  return plate;
}

bool matches(const char* name, const Frame& out, const Frame& want, std::size_t width) {
  std::size_t wrong = 0, first = 0;
  int peak = 0;
  for (std::size_t i = 0; i < out.size(); ++i) {
    if (out[i] == want[i]) continue;
    if (!wrong++) first = i;
    peak = std::max(peak, std::abs(out[i] - want[i]));
  }
  if (wrong) {
    std::printf("%s: %zu of %zu bytes wrong, by up to %d; first at (%zu,%zu): %d, expected %d\n",
                name, wrong, out.size(), peak, first / 4 % width, first / 4 / width, out[first],
                want[first]);
  }
  return !wrong;
}

float fraction(float x) { return x - std::floor(x); }

// A bilinear read along one axis: the position is rounded to 1/256 texel, the value to 1/16
// byte, both with halves upwards. The target then stores the nearest byte.
int read(const Frame& plate, std::size_t first, std::size_t stride, int length, float coord) {
  const double texel = std::floor(double(coord * length) * 256 + .5) / 256 - .5;
  const int left = std::floor(texel);
  const auto at = [&](int i) { return plate[first + std::clamp(i, 0, length - 1) * stride]; };
  const double value = at(left) + (at(left + 1) - at(left)) * (texel - left);
  return std::nearbyint(255. * (float(std::floor(value * 16 + .5) / 16) / 255));
}

// Every pair of bytes. Uniform rows do not see the line shift, so the output is the stored mix.
bool mix() {
  constexpr std::size_t rows = 1 << 14;
  Frame a(4 * rows), b(a.size()), out(a.size()), want(a.size());
  for (std::size_t i = 0; i < a.size(); ++i) a[i] = i >> 8, b[i] = i;
  for (const float t : {.25f, .5f, .75f}) {
    for (std::size_t i = 0; i < a.size(); ++i) {
      const float from = a[i] / 255.f, to = b[i] / 255.f;
      want[i] = std::nearbyint(255. * std::fma(t, to, std::fma(-t, from, from)));
    }
    Scan(1, rows, "horizontal-lines").render(a, b, out, t);
    if (!matches("mix", out, want, 1)) return false;
  }
  return true;
}

// The coordinate that a rasterizer interpolates at pixel i of n, `value` at `origin`: 32-pixel
// tiles start from 27-bit products, and the sums inside a tile are cut off to a float.
float interpolated(int i, int n, int across, int sign, int value, int origin) {
  const auto cut = [](double x, int bits) {
    const double unit = std::ldexp(1, std::ilogb(x) + 1 - bits);
    return std::trunc(x / unit) * unit;
  };
  const auto nearest = [](double x, int bits) {
    const double unit = x == 0 ? 1 : std::ldexp(1, std::ilogb(x) + 1 - bits);
    return std::nearbyint(x / unit) * unit;
  };
  const double slope = across * nearest(1. / (double(n) * across), 25);
  const float base = value + sign * nearest(slope * (i / 32 * 32 - origin), 27);
  return cut(base + sign * float(cut(slope, 27)) * (i % 32 + .5), 24);
}

// Value noise a + (b - a) s + (c - a) t (1 - s) + (d - b) t s. Far corners c and d subtract the
// near fraction together with their own whole part, in float.
float lineRate(float x, float y) {
  const float i = std::floor(x), j = std::floor(y);
  float h[4];
  for (int k = 0; k < 4; ++k) h[k] = std::fma(j + k / 2, 78.233f, (i + k % 2) * 12.9898f);
  noiseSine(h);
  for (float& hash : h) hash *= 43758.5453f;
  const auto ease = [](float f) { return f * f * (3 - 2 * f); };
  const float a = fraction(h[0]), b = fraction(h[1]), s = ease(x - i), t = ease(y - j);
  const float left = h[2] - (std::floor(h[2]) + a), right = h[3] - (std::floor(h[3]) + b);
  return 2.6f + std::fma(t, std::fma(1 - s, left, s * right), std::fma(s, b - a, a));
}

// Equal plates pass the mix unchanged, so only the line shift and the texture read are left.
bool lines(bool vertical) {
  const int w = vertical ? 96 : 480, h = vertical ? 480 : 96;
  const Frame plate = noisePlate(4 * w * h);
  Frame out(plate.size()), want(plate.size());
  const char* name = vertical ? "vertical-lines" : "horizontal-lines";
  const Scan scan(w, h, name);
  for (const float t : {.125f, .5f, .625f}) {
    for (int y = 0; y < h; ++y) {
      for (int x = 0; x < w; ++x) {
        // The quad's lower right triangle takes u from its right corner.
        const bool lower = (2 * x + 1) * h + (2 * y + 1) * w >= 2 * w * h;
        const float line = vertical ? interpolated(x, w, h, 1, lower, lower * w)
                                    : interpolated(y, h, w, -1, 1, 0);
        const float shift = t / 2 * (vertical ? lineRate(line * 2222, .005f * 2222)
                                              : lineRate(.005f * 2222, line * 2222));
        const float along = vertical ? interpolated(y, h, w, 1, 0, 0) : interpolated(x, w, h, 1, 0, 0);
        const float coord = fraction(shift < 1 ? along - shift : along);
        for (int c = 0; c < 4; ++c) {
          want[4 * (y * w + x) + c] = vertical ? read(plate, 4 * x + c, 4 * w, h, coord)
                                               : read(plate, 4 * y * w + c, 4, w, coord);
        }
      }
    }
    scan.render(plate, plate, out, t);
    if (!matches(name, out, want, w)) return false;
  }
  return true;
}

// Slices cover start <= v < end, with v rising over the rows of an upside-down target. The 128
// row centers are odd multiples of 1/256, where hashes above 32768 put half of the boundaries.
bool slices() {
  constexpr int w = 64, h = 128;
  const Frame plate = noisePlate(4 * w * h);
  Frame out(plate.size()), want(plate.size());
  int decided = 0;
  for (int frame = 1; frame < 24; ++frame) {
    const float t = timeProgress(frame / 24.), phase = std::min(t, 1 - t);
    const float seed = std::fma(phase, .8f, std::floor(t * (.2f * phase) * 144));
    const auto random = [&](float key) {
      float hash[] = {std::fma(key, 4.1414f, seed * 12.9898f)};
      noiseSine(hash);
      return fraction(hash[0] * 43758.5453f);
    };
    for (int y = 0; y < h; ++y) {
      const float v = targetRow(h - 1 - y, h), center = 1 - (y + .5f) / h;
      float offset = 0, centered = 0;
      for (int i = 0; i < int(8 * phase) + 1; ++i) {
        const float start = random(2345.f + i), end = fraction(start + .25f * random(9035.f + i));
        const float delta = .8f * phase * (random(9625.f + i) - .5f);
        if (start <= v && v < end) offset = delta;
        if (start <= center && center < end) centered = delta;
      }
      decided += offset != centered;
      for (int x = 0; x < w; ++x) {
        const float coord = fraction(interpolated(x, w, h, 1, 0, 0) + offset);
        for (int c = 0; c < 3; ++c) want[4 * (y * w + x) + c] = read(plate, 4 * y * w + c, 4, w, coord);
        want[4 * (y * w + x) + 3] = 255;
      }
    }
    Scan(w, h, "glitch").render(plate, plate, out, frame / 24.);
    if (!matches("glitch", out, want, w)) return false;
  }
  if (!decided) std::puts("glitch: no boundary fell on a row center");
  return decided;
}

int main(int, char** argv) {
  const std::string_view part = argv[1];
  return !(part == "mix" ? mix() : part == "slices" ? slices() : lines(part == "columns"));
}
"""


class ScanTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = Path(__file__).resolve().parent
        cls.directory = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.directory.cleanup)
        cls.binary = Path(cls.directory.name) / "scan-probe"
        subprocess.run(
            [*shlex.split(os.environ.get("CXX") or "c++"), "-std=c++20", "-O2", "-Wall", "-Wextra",
             "-Werror", "-I", folder, "-x", "c++", "-", "-o", cls.binary],
            # Quoted includes look in the working directory before the -I folder.
            input=PROBE, text=True, check=True, timeout=90, cwd=folder,
        )

    def check(self, part):
        run = subprocess.run([self.binary, part], capture_output=True, text=True, timeout=45)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)

    def test_mix_is_stored_like_a_render_target(self):
        self.check("mix")

    def test_row_shifts_keep_shader_rounding(self):
        self.check("rows")

    def test_column_shifts_keep_shader_rounding(self):
        self.check("columns")

    def test_slices_use_the_interpolated_row(self):
        self.check("slices")


if __name__ == "__main__":
    unittest.main()
