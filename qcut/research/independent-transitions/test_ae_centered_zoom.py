"""Centered zoom sampling and nested motion through the graph CLI."""

import unittest
from unittest.mock import patch

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class CenteredZoomTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")

    def surface(self, image, **effect):
        h, w = image.shape[:2]
        self.recipe["graph"] = [
            dict(id="plate", op="layers", layers=[dict(source="image", asset="test")]),
            dict(id="result", **effect),
        ]
        with patch("import_ae_media.media_frames", return_value=[image]):
            self.build(replace=True)
        self.render(width=w, height=h, n=5)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, h, w, 4)

    def test_centered_zoom_blurs_both_ways_and_renormalizes_edges(self):
        image = np.full((41, 81, 4), (0, 72, 16, 255), np.uint8)
        image[:, 60, 0] = 255
        frames = self.surface(image, op="centered-zoom", inputs=["plate"],
                              amount=[[0, 0, "hold"], [.5, .8]])
        np.testing.assert_array_equal(frames[1], image)
        np.testing.assert_array_equal(frames[2, :, :, 1:], image[:, :, 1:])
        self.assertTrue(10 < frames[2, 20, 55, 0] < 30)
        self.assertTrue(7 < frames[2, 20, 67, 0] < 20)
        self.assertEqual(frames[2, 20, 40, 0], 0)

    def test_center_y_uses_bottom_origin(self):
        image = np.full((41, 31, 4), (0, 22, 16, 255), np.uint8)
        image[10, :, 0] = 255
        frames = self.surface(image, op="centered-zoom", inputs=["plate"], amount=1,
                              centerY=[[0, 1 - 10.5 / 41, "hold"], [.5, -.25]])
        self.assertEqual(frames[1, 10, 15, 0], 255)
        self.assertLess(frames[2, 10, 15, 0], 15)

    def test_nested_transform_matches_single_rasterization(self):
        image = np.full((40, 64, 4), (27, 36, 17, 255), np.uint8)
        image[:, :, 2] = np.arange(64) * 4
        image[:, :, 1] = np.arange(40)[:, None] * 6
        window = dict(op="window", inputs=["A", "plate"], anchor=[.5, .625], mirror=True)
        nested = self.surface(image, **window, pose=dict(cx=.625, cy=.5, width=.5, height=.75),
                              parentPath=[[0, 1, .3, .3, .7, .7] + [.5, .75] * 4],
                              parentScale=1.5, parentAnchor=[.5, .625])
        flat = self.surface(image, **window, pose=dict(cx=.6875, cy=.5625, width=.75, height=1.125))
        np.testing.assert_allclose(nested, flat, atol=1)

    def test_invalid_pivot_motion_and_zoom(self):
        for node in [dict(op="window", parentAnchor=[.5, .5]),
                     dict(op="window", parentPath=[], parentAnchor=[.5, .5]),
                     dict(op="window", parentPath=[], parentAnchor=[.5]),
                     dict(op="centered-zoom", amount=1.26),
                     dict(op="centered-zoom", centerY=-1.001)]:
            with self.subTest(node=node), self.assertRaises(ValueError):
                self.recipe["graph"] = [dict(id="result", **node)]
                self.build(replace=True)
