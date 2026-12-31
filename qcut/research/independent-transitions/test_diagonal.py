"""Synthetic regression probe for ae-diagonal-scan.hpp. No arguments, reference frames or GPU."""

import os
import pathlib
import shlex
import subprocess
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent

# Expected values are computed here in integers or double precision, never with the header's own functions.
# layers() leaves out pixels too close to a decision for float shader arithmetic. edges() and ink() are about exactly those.
SOURCE = r"""
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include "ae-diagonal-scan.hpp"
using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;
constexpr int W = 256, H = 144;
constexpr double pi = 3.14159265358979323846;

struct Count {
  long long wrong = 0, seen = 0;
  void operator()(bool right) { ++seen, wrong += !right; }
};

void report(const char* name, Count n, long long least) {
  std::printf("%lld %lld %lld %s\n", n.wrong, n.seen, least, name);
}

Frame picture(const std::function<int(int, int, int)>& value, int w = W, int h = H) {
  Frame out(4 * w * h);
  for (int i = 0; i < 4 * w * h; ++i) out[i] = value(i / 4 % w, i / 4 / w, i % 4);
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

double position(int x, int y, int w = W, int h = H) {
  return .5 + ((x + .5) / w - .5) * std::cos(pi / 18) + ((y + .5) / h - .5) * std::sin(pi / 18);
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

// Contour byte before it is rounded: Sobel taps at 1/256 texel, each kept to 1/16 byte.
double sobel(const std::function<int(int, int)>& plate, int x, int y, int w = W, int h = H) {
  const int near = std::lround(256 * std::min(w, h) / 720.);
  const auto texel = [&](int col, int row) { return plate(std::clamp(col, 0, w - 1), std::clamp(row, 0, h - 1)); };
  long long dx = 0, dy = 0;
  for (int j = -1; j <= 1; ++j) for (int i = -1; i <= 1; ++i) {
    if (!i && !j) continue;
    const auto line = [&](int row) { return i ? (256 - near) * texel(x, row) + near * texel(x + i, row) : 256 * texel(x, row); };
    const int v = ((j ? (256 - near) * line(y) + near * line(y + j) : 256 * line(y)) + 2048) >> 12;
    dx += v * i * (j ? 1 : 2), dy += v * j * (i ? 1 : 2);
  }
  const double m = std::min(1., (dx * dx + dy * dy) / (4080. * 4080));
  return 255 * m * m * (3 - 2 * m);
}

void layers() {
  DiagonalScan effect(W, H);
  Frame out(4 * W * H);
  const Frame black = picture([](int, int, int k) { return k == 3 ? 255 : 0; }), clear(out.size());
  Count dots, alpha, palette, contour;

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
        if (std::abs(ink) > 1e-4) dots(out[4 * (y * W + x)] == (ink > 0 ? 255 : 0));
      }
    }

    // Alpha of the same layer. The input is drawn over itself first, in integer arithmetic.
    const auto cover = [](int x, int y) { const int v = noise(x, y, 0); return v + (v * (255 - v) + 127) / 255; };
    effect.render(clear, picture([](int x, int y, int) { return noise(x, y, 0); }), out, progress);
    for (int y = 0; y < H; ++y) for (int x = 0; x < W; ++x)
      if (between(position(x, y), bands.border, bands.start))
        alpha(out[4 * (y * W + x) + 3] == stored(halfLookup(cover, x, y)));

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
        palette(out[4 * (y * W + x) + c] == std::floor(byte + .5));
      }
    }

    effect.render(black, picture([](int x, int y, int k) { return k == 3 ? 255 : noise(x, y, k); }), out,
                  progress);
    for (int y = 0; y < H; ++y) for (int x = 0; x < W; ++x) {
      if (!between(position(x, y), bands.rainbow, bands.border)) continue;
      for (int c = 0; c < 3; ++c) {
        const double byte = sobel([&](int i, int j) { return position(i, j) <= bands.border ? noise(i, j, c) : 0; }, x, y);
        if (std::abs(byte - std::floor(byte) - .5) > 1e-3) contour(out[4 * (y * W + x) + c] == std::floor(byte + .5));
      }
    }
  }
  report("ink dots", dots, 10000);
  report("dot alphas", alpha, 10000);
  report("palette bytes", palette, 10000);
  report("contour bytes", contour, 10000);
}

// What the GPU makes of a plate's coordinates. Its interpolation restarts every 32 pixels from a rounded value, adds a
// rounded step and cuts the sum to 24 bits. The checksum stands for the values read back from an Apple GPU.
struct Plate {
  int w, h;
  std::vector<float> u, v;  // v points up. The target is taken to be upside down, so v rises with its rows.

  Plate(int width, int height, std::uint32_t measured) : w(width), h(height), u(axis(w, h)), v(axis(h, w)) {
    std::reverse(v.begin(), v.end());
    std::uint32_t sum = 2166136261u;
    for (const auto* line : {&u, &v}) for (float value : *line) {
      std::uint32_t bits;
      std::memcpy(&bits, &value, 4);
      sum = (sum ^ bits) * 16777619u;
    }
    if (sum == measured) return;
    std::puts("this formula no longer gives the measured coordinates");
    std::exit(2);
  }

  static double keep(double value, int bits, double (*round)(double)) {
    int exponent;
    const double mantissa = std::frexp(value, &exponent);
    return std::ldexp(round(std::ldexp(mantissa, bits)), exponent - bits);
  }

  static std::vector<float> axis(int size, int across) {
    const double slope = across * keep(1. / (double(size) * across), 25, std::nearbyint);
    const float step = slope;
    std::vector<float> out(size);
    for (int i = 0; i < size; ++i) {
      const float start = slope * (i - i % 32);
      out[i] = keep(start + step * (i % 32 + .5), 24, std::trunc);
    }
    return out;
  }
};

// A shader dot product rounds its first product and adds the second one before it rounds again.
float dot(double ax, double ay, double bx, double by) { return float(ax * bx) + ay * by; }

// Which layer do the pixels on both sides of a band's edge show? One rule is changed at a time to see which one decides.
void edges(int w, int h, std::uint32_t measured, Count (&count)[3]) {
  constexpr float c = .984807753f, s = -.173648178f;
  constexpr int a[] = {10, 20, 60, 255}, b[] = {200, 100, 30, 255};
  const Plate plate(w, h, measured);
  const Frame from = picture([&](int, int, int k) { return a[k]; }, w, h);
  const Frame to = picture([&](int, int, int k) { return b[k]; }, w, h);
  DiagonalScan effect(w, h);
  Frame out(from.size());
  std::vector<int> edge[4];  // number of pixels a band covers in each row

  for (int step = 1; step < 1920; ++step) {
    const Bands bands(step / 1920.);
    const double limits[] = {bands.finish, bands.rainbow, bands.border, bands.start};
    std::vector<std::array<int, 3>> calls;
    for (int k = 0; k < 4; ++k) {
      // The completion p of a wipe is a float. It removes what lies before 2p - 1 and keeps an exact hit.
      const float limit = 2 * float((limits[k] + .5) / 2) - 1;
      const float percent = 2 * ((k < 3 ? .99f : 1.f) * float((limits[k] + .5) / (k < 3 ? 1.98 : 2))) - 1;
      edge[k].assign(h, 0);
      for (int y = 0; y < h; ++y) {
        const float v = plate.v[y] - .5f, flat = 1 - (y + .5f) / h - .5f;
        const auto covers = [&](int x) { return dot(plate.u[x] - .5f, v, c, s) < limit; };
        int x = std::clamp(int(((limits[k] - .5 - v * s) / c + .5) * w - .5), 0, w - 1);
        while (x > 0 && !covers(x - 1)) --x;
        while (x < w && covers(x)) ++x;
        edge[k][y] = x;
        for (int side : {x - 1, x}) {
          if (side < 0 || side == w) continue;
          const bool in = side < x;
          const float u = plate.u[side] - .5f, d = dot(u, v, c, s), plain = (side + .5f) / w - .5f;
          const bool limitDecides = (d <= limit) != in || (d < percent) != in ||
                                    (float(d + .5) <= float(limits[k])) != in;
          const bool projectionDecides = (dot(plain, flat, c, s) < limit) != in || (dot(v, u, s, c) < limit) != in;
          const int kind = limitDecides == projectionDecides ? 0 : limitDecides ? 1 : 2;
          if (!kind && y % 16) continue;
          calls.push_back({side, y, kind});
          // The contour never shows its own pixel's mask, only its neighbours'.
          if (k == 2 && side) calls.push_back({side - 1, y, kind});
        }
      }
    }
    if (std::all_of(calls.begin(), calls.end(), [](const auto& call) { return call[2] == 0; })) continue;
    effect.render(from, to, out, step / 1920.);
    for (const auto& [x, y, kind] : calls) {
      const std::uint8_t* p = &out[4 * (y * w + x)];
      const auto shows = [&](const int* color) { return p[0] == color[0] && p[1] == color[1] && p[2] == color[2]; };
      bool right = false;
      if (x < edge[0][y]) right = shows(b);
      else if (x < edge[1][y]) right = std::max({p[0], p[1], p[2]}) == 255 && std::min({p[0], p[1], p[2]}) == 0;
      else if (x < edge[2][y]) {
        int color[3];
        for (int i = 0; i < 3; ++i)
          color[i] = std::lround(sobel([&](int col, int row) { return col < edge[2][row] ? b[i] : 0; }, x, y, w, h));
        right = shows(color);
      } else if (x >= edge[3][y]) right = shows(a);
      else right = p[0] == p[1] && p[1] == p[2] && p[0] % 255 == 0;
      count[kind](right);
    }
  }
}

// Every 4x4 block has the colour that puts the ink of one of its pixels just above or just below the threshold.
void ink(int w, int h, std::uint32_t measured, Count& count) {
  const Plate plate(w, h, measured);
  struct Block { int x, y, color[3]; bool usable, dark; };
  std::vector<Block> blocks;
  std::uint32_t n = 1;
  const auto random = [&] { n ^= n << 13, n ^= n >> 17, n ^= n << 5; return n; };
  for (int j = 0; j < h / 4; ++j) for (int i = 0; i < w / 4; ++i) {
    Block block{4 * i + 1 + int(random() >> 31), 4 * j + 1 + int(random() >> 31), {}, false, false};
    const float u = (plate.u[block.x] - .5f) * (float(w) / h), v = plate.v[block.y] - .5f;
    const float p = 51 * dot(u, v, .8660254f, .5f), q = dot(u, v, -.5f, .8660254f);
    const double paper = .9 - std::hypot(p - std::floor(p) - .5, q - std::floor(q) - .5);
    // The luma of byte colours moves in steps of 1/255000, so some thresholds have no colour close enough.
    for (int tries = 0; tries < 4000 && !block.usable; ++tries) {
      auto& [r, g, blue] = block.color;
      r = random() >> 24, blue = random() >> 24, g = std::lround((255 * paper - .299 * r - .114 * blue) / .587);
      const double above = (.299 * r + .587 * g + .114 * blue) / 255 - paper;
      block.usable = g >= 0 && g <= 255 && std::abs(above) > 2e-7 && std::abs(above) < 2e-6;
      block.dark = above < 0;
    }
    blocks.push_back(block);
  }
  const Frame from(4 * w * h, 255);
  const Frame to = picture([&](int x, int y, int k) {
    return k == 3 ? 255 : blocks[std::min(y / 4, h / 4 - 1) * (w / 4) + std::min(x / 4, w / 4 - 1)].color[k];
  }, w, h);
  DiagonalScan effect(w, h);
  Frame out(from.size());
  for (double progress = .3; progress < .62; progress += .02) {
    const Bands bands(progress);
    effect.render(from, to, out, progress);
    for (const Block& block : blocks)
      if (block.usable && between(position(block.x, block.y, w, h), bands.border, bands.start))
        count(out[4 * (block.y * w + block.x)] == (block.dark ? 0 : 255));
  }
}

int main() {
  layers();
  Count edge[3], dots;
  edges(777, 333, 0x6dc65fd7u, edge);
  edges(333, 777, 0x2a85715fu, edge);
  edges(1100, 330, 0xd2991484u, edge);
  edges(330, 1100, 0x0053440eu, edge);
  report("other edges", edge[0], 10000);
  report("edges decided by the limit", edge[1], 20);
  report("edges decided by the projection", edge[2], 20);
  ink(1100, 330, 0xd2991484u, dots);
  ink(330, 1100, 0x0053440eu, dots);
  report("ink decided by the dot product", dots, 5000);
}
"""


class DiagonalScanTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        compiler = shlex.split(os.environ.get("CXX", "c++"))
        with tempfile.TemporaryDirectory() as folder:
            binary = pathlib.Path(folder, "probe")
            flags = ["-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror", "-I", str(HERE)]
            # Source on stdin resolves quoted includes in the working directory first.
            built = subprocess.run(compiler + flags + ["-x", "c++", "-", "-o", str(binary)], cwd=HERE,
                                   input=SOURCE, text=True, capture_output=True, timeout=300)
            if built.returncode:
                raise AssertionError(built.stderr)
            ran = subprocess.run([str(binary)], text=True, capture_output=True, timeout=60)
            if ran.returncode:
                raise AssertionError(f"probe ended with {ran.returncode}: {ran.stdout}{ran.stderr}")
        cls.counts = {name: (int(wrong), int(seen), int(least))
                      for wrong, seen, least, name in (line.split(" ", 3) for line in ran.stdout.splitlines())}

    def check(self, *names):
        for name in names:
            with self.subTest(name):
                wrong, seen, least = self.counts[name]
                self.assertGreaterEqual(seen, least)
                self.assertEqual(wrong, 0, f"{wrong} of {seen} wrong")

    def test_layers_follow_the_native_rules(self):
        self.check("ink dots", "dot alphas", "palette bytes", "contour bytes")

    def test_band_limit(self):
        self.check("edges decided by the limit")

    def test_band_projection(self):
        self.check("edges decided by the projection")

    def test_other_band_edges(self):
        self.check("other edges")

    def test_ink_dot_product(self):
        self.check("ink decided by the dot product")


if __name__ == "__main__":
    unittest.main()
