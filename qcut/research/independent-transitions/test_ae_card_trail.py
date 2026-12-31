"""Flip windows, transparent coverage and glow for the asset-free card trail."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture

PRESET = "card-trail"


class CardTrailTests(MediaFixture):
    def test_six_card_windows_and_rounded_silhouette(self):
        w, h = 160, 90
        self.render(PRESET, n=41, width=w, height=h)
        data = (self.root / f"{PRESET}.rgba").read_bytes()
        stride = 4 * w * h
        for i, target, mean_alpha in [
            (1, A, 185.76), (7, A, 13.46), (9, B, 9.34), (13, B, 31.08),
            (17, A, 6.79), (21, A, 29.46), (25, B, 17), (27, B, 34.19),
            (31, A, 26.37), (33, A, 20.7), (37, B, 44.42), (39, B, 133.87),
        ]:
            with self.subTest(frame=i):
                frame = data[i * stride:(i + 1) * stride]
                mid = (h // 2 * w + w // 2) * 4
                self.assertEqual(tuple(frame[mid:mid + 4]), target)
                self.assertEqual(frame[:4], bytes(4))
                self.assertAlmostEqual(sum(frame[3::4]) / (w * h), mean_alpha, delta=.2)

    def test_trail_tint_survives_empty_inputs(self):
        empty = (0, 0, 0, 0)
        with patch("test_ae_media.A", empty), patch("test_ae_media.B", empty):
            self.render(PRESET, n=41, width=160, height=90)
        data = (self.root / f"{PRESET}.rgba").read_bytes()
        stride = 4 * 160 * 90
        for i, rgba in [(1, (19.404, 1.442, 1.442, 22.195)),
                        (13, (2.072, 1.494, .073, 3.053)),
                        (19, (.135, .642, .057, 1.496)),
                        (30, (.352, .016, .793, 1.088)),
                        (39, (5.872, .227, .227, 8.609))]:
            with self.subTest(frame=i):
                frame = data[i * stride:(i + 1) * stride]
                self.assertFalse(any(frame[:stride // 3]))
                for channel, expected in enumerate(rgba):
                    self.assertAlmostEqual(sum(frame[channel::4]) / (160 * 90), expected,
                                           delta=.09)

    def test_tilted_card_edge_coverage(self):
        w, h, n = 256, 144, 48
        alphas = []
        # With empty inputs the card adds nothing, so the second render holds the trail alone.
        for colors in [(A, B), ((0, 0, 0, 0),) * 2]:
            self.render(PRESET, n, w, h, colors=colors)
            alphas.append((self.root / f"{PRESET}.rgba").read_bytes()[3::4])
        card, trail = alphas
        # Each row crosses a tilted edge: a card pixel, its neighbour outside, and the alpha the
        # trail may have there. It shows below the card in frame 6, not above it in the others.
        # Native leaves (105, 94) of frame 6 uncovered. The last two card pixels sit just inside
        # their edge and must stay covered.
        for frame, y, inside, outside, behind in [
            (6, 94, 106, 105, range(1, 255)), (13, 47, 118, 119, [0]), (31, 47, 147, 148, [0]),
        ]:
            with self.subTest(frame=frame):
                i, o = ((frame * h + y) * w + x for x in (inside, outside))
                self.assertIn(trail[i], behind)
                self.assertIn(trail[o], behind)
                self.assertEqual(card[i], 255)
                self.assertEqual(card[o], trail[o])

    def test_back_facing_card_exposes_diagonal(self):
        w, h = 180, 320
        self.render(PRESET, n=50, width=w, height=h)
        alpha = (self.root / f"{PRESET}.rgba").read_bytes()[3::4]
        for frame, x, y in [(21, 90, 147), (35, 91, 154)]:
            with self.subTest(frame=frame):
                at = (frame * h + y) * w + x
                self.assertEqual(tuple(alpha[at - 1:at + 2]), (255, 0, 255))
                self.assertEqual((alpha[at - w], alpha[at + w]), (255, 255))

    def test_tiny_buffers_and_deterministic_replay(self):
        for w, h in [(1, 1), (3, 19), (19, 3)]:
            with self.subTest(size=(w, h)):
                self.render(PRESET, n=19, width=w, height=h)
                path = self.root / f"{PRESET}.rgba"
                first = path.read_bytes()
                self.render(PRESET, n=19, width=w, height=h)
                self.assertEqual(first, path.read_bytes())


if __name__ == "__main__":
    unittest.main()
