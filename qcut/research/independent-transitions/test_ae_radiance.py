"""Generated-plate tests for glow selection, alpha and erosion."""

import unittest
from unittest.mock import patch

from test_ae_media import A, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class RadianceTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def render_glow(self, **params):
        self.recipe["graph"] = [dict(id="result", op="radiance", **params)]
        self.build(replace=True)
        return self.render(width=17, height=17, n=5)[2]

    def test_threshold_selects_channels_and_preserves_hue(self):
        self.assertEqual(self.render_glow(radius=50), A)
        self.assertEqual(self.render_glow(high=1, exposure=0), A)
        pixel = self.render_glow(high=1, radius=25)
        self.assertGreater(pixel[0], A[0])
        self.assertGreater(pixel[1], A[1])
        self.assertEqual(pixel[2:], (0, 255))

    def test_streaks_spread_vertically(self):
        lamp = np.zeros((64, 64, 4), np.uint8)
        lamp[28:36, 28:36] = (128, 128, 128, 255)
        self.recipe["graph"] = [
            dict(id="lamp", op="layers", layers=[dict(source="image", asset="plate")]),
            dict(id="result", op="radiance", inputs=["lamp"], radius=300, erode=0),
        ]
        with patch("import_ae_media.media_frames", return_value=[lamp]):
            self.build()
        self.render(width=64, height=64, n=3)
        frame = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 64, 64, 4)[1]
        self.assertGreater(frame[22, 32, 0], 0)
        self.assertFalse(frame[32, 22].any())

    def test_invalid_radiance_parameters(self):
        for p in (dict(low=.5, high=.5), dict(low=1), dict(high=-1), dict(radius=-1),
                  dict(exposure=21), dict(erode=7)):
            with self.subTest(p=p), self.assertRaises(ValueError):
                self.render_glow(**p)
