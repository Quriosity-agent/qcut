"""Generated solids and high-contrast points for the linked halo passes."""

import sys
import unittest

from optical_probe import run_optical_probe


PROBE = r"""
  constexpr unsigned width = 160, height = 90;
  SoftHalo halo(width, height);
  Frame a(4 * width * height), b(a.size()), out(a.size());
  for (unsigned i = 0; i < width * height; ++i) {
    a[4*i] = 160;
    b[4*i + 2] = 160;
    a[4*i + 3] = b[4*i + 3] = 255;
  }
  halo.render(a, b, out, 0);
  assert(out == a);
  halo.render(a, b, out, .5);
  assert(std::abs(out[0] - 80) <= 1 && std::abs(out[2] - 80) <= 1);
  assert(out[3] == 255);
  halo.render(a, b, out, 1);
  assert(out == b);

  std::fill(a.begin(), a.end(), 0);
  for (unsigned i = 0; i < width * height; ++i) a[4*i + 3] = 255;
  const int center = 4 * (45 * width + 80);
  a[center] = a[center+1] = a[center+2] = 255;
  halo.render(a, a, out, .5);
  assert(out[center - 4] > 0 && out[center] < 255);
  const auto saved = out;
  halo.render(a, b, out, .15);
  halo.render(a, a, out, .5);
  assert(out == saved);
"""


@unittest.skipUnless(sys.platform == "darwin", "Requires Metal")
class SoftHaloTests(unittest.TestCase):
    def test_exposure_highlight_spread_and_seek(self):
        run_optical_probe(stem="bokeh", header="soft-halo", body=PROBE)
