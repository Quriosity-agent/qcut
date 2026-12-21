"""Verify which overlapping sectors survive the wipe at representative angles."""

import unittest

from test_ae_media import A, B, MediaFixture

PRESET = "lua-grand-disc"


class GrandDiscTests(MediaFixture):
    def test_ring_edges_and_foreground_order(self):
        w, h = 160, 90
        frames = self.render(PRESET, n=41, width=w, height=h)
        self.assertEqual(frames[13], A)
        self.assertEqual(frames[16], B)
        pixels = (self.root / (PRESET + ".rgba")).read_bytes()
        for frame, gold, white, blue in (
            (8, (134, 63), (136, 77), (93, 78)),
            (14, (37, 14), (64, 10), (106, 31)),
            (16, (24, 61), (20, 33), (155, 20)),
        ):
            for (x, y), color in ((gold, (214, 175, 118, 255)), (white, (255,) * 4), (blue, B)):
                with self.subTest(frame=frame, x=x, y=y):
                    offset = ((frame * h + y) * w + x) * 4
                    self.assertEqual(tuple(pixels[offset:offset + 4]), color)

    def test_small_opaque_frames_keep_full_coverage(self):
        for width, height in ((1, 1), (9, 16), (3, 17), (64, 9)):
            self.render(PRESET, n=9, width=width, height=height)
            pixels = (self.root / (PRESET + ".rgba")).read_bytes()
            self.assertEqual(set(pixels[3::4]), {255})


if __name__ == "__main__":
    unittest.main()
