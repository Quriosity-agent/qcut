"""Which pixel columns do the five strips of flash-strips cover, and which bytes do they hold?

Columns: every strip is a quad. The rasterizer snaps its edges to the nearest 1/256 pixel (ties to the right), and a
pixel center that lies on an edge belongs to the quad on the right of it. The probe derives the columns from that rule
in long double, paints them in the order of the strips and compares them with rendered pictures: a black, b blue, flash
white.

Bytes: the keyframes ease along a Bezier curve that is solved by ten bisection steps. The white base is stored as bytes
before the reveal is mixed over it, and the opacity of the reveal is a byte as well.
"""

import os
import pathlib
import shlex
import subprocess
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent

SOURCE = r"""
#include "flash-strips.hpp"
#include <cstdio>
#include <string>

using namespace qcut::transitions;
using Real = long double;

struct Layout { Real white[5], reveal[5], pivot; };
const Layout portrait{{.10115132L, .30049342L, .49967105L, .69901316L, .89868421L},
                      {.10115132L, .30049342L, .49967105L, .69901316L, .89868421L}, .5L};
const Layout wide{{.10085901L, .30091109L, .50070276L, .70039026L, .90033818L},
                  {.10085901L, .30091109L, .50070276L, .70039026L, .90033818L}, .5L};
const Layout square{{.11740741L, .31925926L, .51740741L, .71796296L, .91592593L},
                    {.11666667L, .31731481L, .5175L, .71712963L, .91592593L}, .58465608L};
const Real starts[] = {0, .73332L, 1.39332L, .36668L, 1.1L};

int failures = 0, columns = 0, pictures = 0, skipped = 0;
int decisive[2][2] = {}, wrong[2][2] = {};  // [white base, reveal][left edge, right edge]

void check(const Layout& layout, int w, int h, double progress) {
  const Real time = progress * 1.96L, moving = .19L + .06L * std::max(0.L, time - 1.76L);
  std::string want(w, 'a'), direct(w, 'a'), edge(w, ' ');
  for (int i = 0; i < 5; ++i) {
    if (time <= starts[i]) continue;
    for (int kind = 0; kind < 2; ++kind) {
      const Real extent = kind ? moving : .202L, left = (kind ? layout.reveal : layout.white)[i] - layout.pivot * extent;
      const Real edges[] = {left * w, (left + extent) * w};
      Real snapped[2];
      for (int side = 0; side < 2; ++side) {
        snapped[side] = std::floor(edges[side] * 256 + .5L) / 256;
        // In the tie halfway to the next step the last bit of a float vertex would decide, not the rule.
        const Real past = (edges[side] - std::floor(edges[side]) - .5L) * 256;
        if (std::abs(past - .5L) < .1L) return void(++skipped);
      }
      for (int x = 0; x < w; ++x) {
        const Real center = x + .5L;
        const bool inside = center >= snapped[0] && center < snapped[1], plain = center > edges[0] && center < edges[1];
        if (inside) want[x] = kind ? 'b' : 'w';
        if (plain) direct[x] = kind ? 'b' : 'w';
        if (inside != plain) edge[x] = char(1 + kind * 2 + (std::abs(center - edges[1]) < std::abs(center - edges[0])));
      }
    }
  }
  std::vector<std::uint8_t> a(std::size_t(w) * h * 4), b(a.size()), out(a.size());
  for (std::size_t i = 0; i < a.size(); i += 4) a[i + 3] = b[i + 2] = b[i + 3] = 255;
  FlashStrips(w, h).render(a, b, out, progress);
  ++pictures;
  for (int x = 0; x < w; ++x) {
    const bool counts = want[x] != direct[x] && edge[x] != ' ';
    if (counts) ++decisive[(edge[x] - 1) / 2][(edge[x] - 1) % 2];
    char got = '?';
    for (int y = 0; y < h; ++y) {
      const auto* p = &out[(std::size_t(y) * w + x) * 4];
      const char now = p[2] == 0 ? 'a' : p[0] == 255 ? 'w' : 'b';
      got = y && now != got ? '?' : now;
    }
    ++columns;
    if (got == want[x]) continue;
    if (counts) ++wrong[(edge[x] - 1) / 2][(edge[x] - 1) % 2];
    if (failures++ < 8)
      std::printf("%dx%d progress %.6f column %d: want %c, got %c\n", w, h, progress, x, want[x], got);
  }
}

// Bezier curve (1/3, 0, 2/3, 1) from 0 to 1, solved by bisection.
Real eased(Real low, Real high, Real time) {
  if (time <= low) return 0;
  if (time >= high) return 1;
  Real from = 0, to = 1, t = .5L;
  for (int step = 0; step < 10; ++step) {
    const Real r = 1 - t, x = r * r * t + 2 * r * t * t + t * t * t;
    (x < (time - low) / (high - low) ? from : to) = t;
    t = (from + to) / 2;
  }
  return 3 * (1 - t) * t * t + t * t * t;
}

// All pairs of a row value in a and a column value in b, inside the strips, for the 47 frames of the reference clock.
void levels() {
  const Real keys[5][6] = {{0, .105078L, .07332L, .171133L, .268867L, .36668L},
                           {.73332L, .838437L, .77L, .875078L, .95043L, 1.06332L},
                           {1.39332L, 1.498438L, 1.46668L, 1.571758L, 1.647109L, 1.76L},
                           {.36668L, .471758L, .40332L, .508437L, .58375L, .69668L},
                           {1.1L, 1.205078L, 1.13668L, 1.241758L, 1.317109L, 1.43L}};
  const int w = 600, h = 256;
  std::vector<std::uint8_t> a(w * h * 4), b(a.size()), out(a.size());
  for (int y = 0; y < h; ++y)
    for (int x = 0; x < w; ++x)
      for (int c = 0; c < 4; ++c) {
        a[(y * w + x) * 4 + c] = c == 3 ? 255 : y;
        b[(y * w + x) * 4 + c] = c == 3 ? 255 : (x * 5 + c * 85) % 256;
      }
  FlashStrips strips(w, h);
  int values = 0, off = 0, peak = 0;
  for (int j = 1; j < 48; ++j) {
    strips.render(a, b, out, j / 48.);
    const Real time = j * 1.96L / 48;
    for (int i = 0; i < 5; ++i) {
      const Real* k = keys[i];
      const Real exposure = eased(k[0], k[1], time);
      const Real opacity = time <= k[3] ? eased(k[2], k[3], time)
                         : time <= k[4] ? 1 - .66L * eased(k[3], k[4], time) : .34L + .66L * eased(k[4], k[5], time);
      const int cover = int(std::floor(opacity * 255 + .5L));
      for (int x = int((wide.white[i] - .09L) * w); x < int((wide.white[i] + .09L) * w); ++x)
        for (int y = 0; y < h; ++y)
          for (int c = 0; c < 4; ++c) {
            const auto o = (y * w + x) * 4 + c;
            const int base = int(std::floor(a[o] + (255 - a[o]) * exposure + .5L));
            const int want = (2 * (base * (255 - cover) + b[o] * cover) + 255) / 510;
            const int error = std::abs(want - out[o]);
            ++values;
            peak = std::max(peak, error);
            if (error && off++ < 4) std::printf("frame %d strip %d, a %d over b %d: want %d, got %d\n", j, i, a[o], b[o], want, out[o]);
          }
    }
  }
  std::printf("%d wrong of %d values inside the strips, largest error %d\n", off, values, peak);
  failures += off != 0;
}

int main() {
  // The case found on a real clip: the left edge of the fourth reveal lies at 648.50021 pixels.
  check(portrait, 1080, 1920, 46. / 48);
  // The same offset at a right edge: 108.50021 pixels, the column stays white.
  check(portrait, 540, 960, 47. / 48);
  // One strip after the other at rest, then all five while the reveals grow.
  const double moments[] = {.11, .3, .5, .66, .82, 44. / 48, 45. / 48, 46. / 48, 47. / 48};
  for (int w = 200; w <= 2400; ++w)
    for (double progress : moments) check(wide, w, 1, progress);
  for (int w = 40; w <= 220; ++w)
    for (double progress : moments) check(square, w, w, progress);
  const char* names[2][2] = {{"white base, left", "white base, right"}, {"reveal, left", "reveal, right"}};
  for (int kind = 0; kind < 2; ++kind)
    for (int side = 0; side < 2; ++side) {
      std::printf("%s: %d of %d edges between a pixel center and the next 1/512 pixel are wrong\n", names[kind][side],
                  wrong[kind][side], decisive[kind][side]);
      if (decisive[kind][side] < 5) std::printf("too few cases\n"), ++failures;
    }
  std::printf("%d wrong of %d columns in %d pictures, %d skipped\n", failures, columns, pictures, skipped);
  levels();
  return failures != 0;
}
"""


class FlashStripsTest(unittest.TestCase):
    def test_strips(self):
        with tempfile.TemporaryDirectory() as folder:
            binary = pathlib.Path(folder) / "strips"
            command = shlex.split(os.environ.get("CXX", "c++")) + ["-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror"]
            command += ["-I", str(HERE), "-x", "c++", "-", "-o", str(binary)]
            # A quoted include in a source from stdin is looked up in the working directory first.
            build = subprocess.run(command, input=SOURCE, text=True, capture_output=True, cwd=HERE, timeout=300)
            self.assertEqual(build.returncode, 0, build.stderr)
            run = subprocess.run([str(binary)], text=True, capture_output=True, timeout=60)
            self.assertEqual(run.returncode, 0, "\n" + run.stdout + run.stderr)


if __name__ == "__main__":
    unittest.main()
