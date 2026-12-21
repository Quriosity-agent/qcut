"""Fold geometry, focus handoff and cut timing for two procedural paper sheets."""

import sys
import unittest

from optical_probe import run_optical_probe


PROBE = r"""
  for (auto [w, h] : {std::pair{320, 180}, std::pair{90, 160}}) {
    StickyNote note(w, h);
    Frame a(4 * w * h), b(a.size()), out(a.size());
    for (int y = 0; y < h; ++y) {
      for (int x = 0; x < w; ++x) {
        int i = 4 * (y * w + x);
        a[i] = b[i] = x * 255 / w;
        a[i+1] = b[i+1] = y * 255 / h;
        b[i+2] = a[i+3] = b[i+3] = 255;
      }
    }
    note.render(a, b, out, 0);
    assert(out == a);
    note.render(a, b, out, .525);
    const auto saved = out;
    auto blue = [&](int u, int v) { return out[4 * ((v * h / 10) * w + u * w / 10) + 2]; };
    assert(blue(2, 3) > 235 && blue(8, 7) < 10);
    note.render(a, b, out, .70);
    assert(blue(8, 7) < 10);
    note.render(a, b, out, .705);
    assert(blue(8, 7) > 225);
    note.render(a, b, out, 1);
    assert(out == b);
    note.render(a, b, out, .525);
    assert(out == saved);
  }
"""


@unittest.skipUnless(sys.platform == "darwin", "Requires Metal")
class StickyNoteTests(unittest.TestCase):
    def test_stacked_folds_and_cut_boundary(self):
        run_optical_probe(stem="bokeh", header="sticky-note", body=PROBE)
