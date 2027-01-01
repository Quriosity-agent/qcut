"""Signed lens displacement and pixel coverage of translated cards."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class FisheyeTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")

    def frames(self, width, height):
        self.render(width=width, height=height, n=5)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, height, width, 4)

    def test_inflated_plate_keeps_local_padding_through_a_background_pass(self):
        # The rightmost centre is 5e-7 inside the unpadded extent.
        for plate, expected in (
            (dict(op="inflate", inputs=["A"], amount=1), B),
            (dict(op="layers", base="A"), A),
        ):
            with self.subTest(source=plate["op"]):
                self.recipe["graph"] = [
                    dict(id="plate", **plate),
                    dict(id="back", op="layers", base="B"),
                    dict(id="card", op="window", inputs=["back", "plate"], pose=dict(cx=.4375005)),
                ]
                self.build(replace=True)
                self.assertEqual(tuple(self.frames(8, 32)[2, 1, 7]), expected)

    def test_signed_lens_preserves_center_and_border_coverage(self):
        self.recipe["graph"] = [
            dict(id="plate", op="layers", layers=[dict(source="image", asset="test")]),
            dict(id="lens", op="fisheye", inputs=["plate"],
                 amount=[[.25, -.8, "hold"], [.5, 0, "hold"], [.75, .8]]),
        ]
        for width, height in [(1, 1), (41, 31), (41, 81)]:
            with self.subTest(size=(width, height)):
                image = np.full((height, width, 4), A, np.uint8)
                image[:, :, 1] = np.arange(width) * 6
                with patch("import_ae_media.media_frames", return_value=[image]):
                    self.build(replace=True)
                frames = self.frames(width, height)
                self.assertTrue(np.all(frames[1:-1, :, :, 3] == 255))
                np.testing.assert_array_equal(frames[2], image)
                mid = height // 2
                self.assertTrue(np.all(frames[1:-1, mid, width // 2] == image[mid, width // 2]))
                if width > 1:
                    self.assertGreater(frames[1, mid, 30, 1], image[mid, 30, 1])
                    self.assertLess(frames[3, mid, 30, 1], image[mid, 30, 1])

    def test_adjacent_cards_do_not_share_raster_edge(self):
        for half_open in (True, False):
            self.recipe["graph"] = [dict(id="card", op="window", inputs=["A", "B"],
                                         halfOpen=half_open,
                                         pose=dict(cx=.5625, cy=.5625, width=.5, height=.5))]
            self.build(replace=True)
            card = self.frames(8, 8)[2]
            self.assertEqual(tuple(card[2, 2]), B)
            self.assertEqual(tuple(card[6, 4]), A if half_open else B)
            self.assertEqual(tuple(card[4, 6]), A if half_open else B)

    def test_masked_card_covers_exact_pixel_centers(self):
        # The stored .45 is slightly smaller, so the edge lies just past pixel center 148.5.
        for width, height, center, size, axis, first, last in [
                (540, 40, .5, .45, "x", 149, 390), (40, 540, .5, .45, "y", 149, 390),
                (8, 8, .5625, .5, "x", 2, 5), (8, 8, .5625, .5, "y", 2, 5)]:
            with self.subTest(size=(width, height), axis=axis):
                self.recipe["graph"] = [dict(id="card", op="window", inputs=["A", "B"],
                                             halfOpen=True,
                                             pose=dict(cx=center, cy=center, width=size,
                                                       height=size, radius=128))]
                self.build(replace=True)
                card = self.frames(width, height)[2]
                line = card[height // 2] if axis == "x" else card[:, width // 2]
                expected = np.full_like(line, A)
                expected[first:last + 1] = B
                np.testing.assert_array_equal(line, expected)

    def test_invalid_parameters(self):
        for node in [dict(op="fisheye", inputs=["B"], amount=1.1),
                     dict(op="fisheye", inputs=["A", "B"]),
                     dict(op="window", inputs=["A", "B"], halfOpen=1)]:
            with self.subTest(node=node), self.assertRaises(ValueError):
                self.recipe["graph"] = [dict(id="bad", **node)]
                self.build(replace=True)
