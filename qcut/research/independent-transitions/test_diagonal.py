"""Synthetic regression probe for ae-diagonal-scan.hpp. No arguments, reference frames or GPU."""

import os
import pathlib
import shlex
import subprocess
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent

# Expected values are computed here in integers or double precision. Pixels too close to a
# decision for float shader arithmetic are left out.
SOURCE = r"""
#include <cstdio>
#include <functional>
#include "ae-diagonal-scan.hpp"
using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;
constexpr int W = 256, H = 144;
constexpr double pi = 3.14159265358979323846;

Frame picture(const std::function<int(int, int, int)>& value) {
  Frame out(4 * W * H);
  for (int i = 0; i < 4 * W * H; ++i) out[i] = value(i / 4 % W, i / 4 / W, i % 4);
  return out;
}

int noise(int x, int y, int k) {
  std::uint32_t n = (y * W + x) * 4 + k + 1;
  for (int i = 0; i < 3; ++i) n = (n ^ n >> 15) * 2246822519u;
  return n >> 24;
}

// The exporter halves the curve parameter ten times and takes the middle of what is left.
double solve(double x1, double y1, double x2, double y2, double fraction) {
  const auto bezier = [](double p, double q, double t) {
    return 3 * p * (1 - t) * (1 - t) * t + 3 * q * (1 - t) * t * t + t * t * t;
  };
  double low = 0, high = 1;
  for (int i = 0; i < 10; ++i) {
    const double t = (low + high) / 2;
    (bezier(x1, x2, t) > fraction ? high : low) = t;
  }
  return bezier(y1, y2, (low + high) / 2);
}

struct Bands {
  double start, border, rainbow, finish, phase;

  explicit Bands(double progress) {
    const double time = progress * (59. / 30 - .00001);
    const auto wipe = [&](double from, double to) {
      return solve(.6, 0, .4, 1, std::clamp((time - from) / (to - from), 0., 1.));
    };
    start = 2 * wipe(0, 1.633333) - .5;
    border = 1.98 * wipe(.066667, 1.7) - .5;
    rainbow = 1.98 * wipe(.133333, 1.766667) - .5;
    finish = 1.98 * wipe(.2, 1.833333) - .5;
    phase = solve(1. / 6, 1. / 6, 5. / 6, 5. / 6, time / 1.966667);
  }
};

double position(int x, int y) {
  return .5 + ((x + .5) / W - .5) * std::cos(pi / 18) + ((y + .5) / H - .5) * std::sin(pi / 18);
}

bool between(double d, double low, double high) { return d > low + 1e-6 && d < high - 1e-6; }

// An exact half byte is stored toward mid-gray.
double stored(double v) { return v < 128 ? std::floor(v + .5) : std::ceil(v - .5); }

// Half-size RGBA8 picture of a plate, looked up at a full-size pixel, before it is stored again.
double halfLookup(const std::function<int(int, int)>& plate, int x, int y) {
  const auto texel = [&](int i, int j) {
    i = 2 * std::clamp(i, 0, W / 2 - 1), j = 2 * std::clamp(j, 0, H / 2 - 1);
    return stored((plate(i, j) + plate(i + 1, j) + plate(i, j + 1) + plate(i + 1, j + 1)) / 4.);
  };
  const int i = x / 2, j = y / 2, s = x % 2 ? 1 : -1, t = y % 2 ? 1 : -1;
  return (9 * texel(i, j) + 3 * texel(i + s, j) + 3 * texel(i, j + t) + texel(i + s, j + t)) / 16;
}

int main() {
  DiagonalScan effect(W, H);
  Frame out(4 * W * H);
  const Frame black = picture([](int, int, int k) { return k == 3 ? 255 : 0; }), clear(out.size());
  long long dots = 0, alpha = 0, palette = 0, contour = 0, seen[4]{};

  for (double progress : {.34, .37, .4, .43, .46, .49, .52, .55}) {
    const Bands bands(progress);

    // Ink dots: every 2x2 block of the source lies exactly between two bytes.
    for (int dark : {100, 151}) {
      const auto plate = [&](int x, int) { return dark + x % 2; };
      effect.render(black, picture([&](int x, int y, int k) { return k == 3 ? 255 : plate(x, y); }),
                    out, progress);
      for (int y = 0; y < H; ++y) for (int x = 0; x < W; ++x) {
        if (!between(position(x, y), bands.border, bands.start)) continue;
        const double u = (x + .5 - W / 2.) / H, v = .5 - (y + .5) / H;
        const double p = 51 * (std::cos(pi / 6) * u + .5 * v), q = std::cos(pi / 6) * v - .5 * u;
        const double ink = halfLookup(plate, x, y) / 255 +
                           std::hypot(p - std::floor(p) - .5, q - std::floor(q) - .5) - .9;
        if (std::abs(ink) < 1e-4) continue;
        ++seen[0], dots += out[4 * (y * W + x)] != (ink > 0 ? 255 : 0);
      }
    }

    // Alpha of the same layer. The input is drawn over itself first, in integer arithmetic.
    const auto cover = [](int x, int y) { const int v = noise(x, y, 0); return v + (v * (255 - v) + 127) / 255; };
    effect.render(clear, picture([](int x, int y, int) { return noise(x, y, 0); }), out, progress);
    for (int y = 0; y < H; ++y) for (int x = 0; x < W; ++x) {
      if (!between(position(x, y), bands.border, bands.start)) continue;
      ++seen[1], alpha += out[4 * (y * W + x) + 3] != stored(halfLookup(cover, x, y));
    }

    // Palette: gray x at the solved phase.
    effect.render(black, picture([](int x, int, int k) { return k == 3 ? 255 : x; }), out, progress);
    for (int y = 0; y < H; ++y) for (int x = 1; x < W - 1; ++x) {
      if (!between(position(x, y), bands.finish, bands.rainbow)) continue;
      const double turn = x / 255. + bands.phase, hue = 6 * (turn - std::floor(turn));
      const int k = hue;
      const double t = (hue - k) / 1.006;
      const double rgb[][3] = {{1, t, 0}, {1 - t, 1, 0}, {0, 1, t}, {0, 1 - t, 1}, {t, 0, 1}, {1, 0, 1 - t}};
      for (int c = 0; c < 3; ++c) {
        const double byte = 255 * rgb[k][c];
        if (std::abs(byte - std::floor(byte) - .5) < .01 || hue - k < 1e-4 || hue - k > 1 - 1e-4) continue;
        ++seen[2], palette += out[4 * (y * W + x) + c] != std::floor(byte + .5);
      }
    }

    // Contour: Sobel taps at 1/256 texel, each kept to 1/16 byte.
    effect.render(black, picture([](int x, int y, int k) { return k == 3 ? 255 : noise(x, y, k); }), out,
                  progress);
    const int near = std::lround(256 * H / 720.);
    const auto tap = [&](int x, int y, int i, int j, int c) {
      const auto texel = [&](int col, int row) {
        col = std::clamp(col, 0, W - 1), row = std::clamp(row, 0, H - 1);
        return position(col, row) <= bands.border ? noise(col, row, c) : 0;
      };
      const auto line = [&](int row) { return i ? (256 - near) * texel(x, row) + near * texel(x + i, row) : 256 * texel(x, row); };
      return ((j ? (256 - near) * line(y) + near * line(y + j) : 256 * line(y)) + 2048) >> 12;
    };
    for (int y = 0; y < H; ++y) for (int x = 0; x < W; ++x) {
      if (!between(position(x, y), bands.rainbow, bands.border)) continue;
      for (int c = 0; c < 3; ++c) {
        long long dx = 0, dy = 0;
        for (int j = -1; j <= 1; ++j) for (int i = -1; i <= 1; ++i) {
          if (!i && !j) continue;
          const int v = tap(x, y, i, j, c);
          dx += v * i * (j ? 1 : 2), dy += v * j * (i ? 1 : 2);
        }
        const double m = std::min(1., (dx * dx + dy * dy) / (4080. * 4080)), byte = 255 * m * m * (3 - 2 * m);
        if (std::abs(byte - std::floor(byte) - .5) < 1e-3) continue;
        ++seen[3], contour += out[4 * (y * W + x) + c] != std::floor(byte + .5);
      }
    }
  }
  std::printf("wrong: %lld of %lld ink dots, %lld of %lld dot alphas, %lld of %lld palette bytes, "
              "%lld of %lld contour bytes\n",
              dots, seen[0], alpha, seen[1], palette, seen[2], contour, seen[3]);
  for (auto n : seen) if (n < 10000) return 2;
  return dots || alpha || palette || contour;
}
"""


class DiagonalScanTest(unittest.TestCase):
    def test_bands_follow_the_native_rules(self):
        compiler = shlex.split(os.environ.get("CXX", "c++"))
        with tempfile.TemporaryDirectory() as folder:
            binary = pathlib.Path(folder, "probe")
            flags = ["-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror", "-I", str(HERE)]
            # Source on stdin resolves quoted includes in the working directory first.
            built = subprocess.run(compiler + flags + ["-x", "c++", "-", "-o", str(binary)], cwd=HERE,
                                   input=SOURCE, text=True, capture_output=True, timeout=300)
            self.assertEqual(built.returncode, 0, built.stderr)
            ran = subprocess.run([str(binary)], text=True, capture_output=True, timeout=60)
            self.assertEqual(ran.returncode, 0, ran.stdout + ran.stderr)


if __name__ == "__main__":
    unittest.main()
