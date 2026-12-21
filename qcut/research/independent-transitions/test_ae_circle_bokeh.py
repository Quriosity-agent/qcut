"""Check aperture, alpha and highlights without media packages."""

import unittest
from unittest.mock import patch

from test_ae_media import A, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class CircleBokehTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def test_highlights_spread_color_and_coverage(self):
        plate = np.zeros((32, 32, 4), np.uint8)
        plate[12:20, 12:20] = (255, 0, 0, 255)
        self.recipe["graph"] = [
            dict(id="plate", op="layers", layers=[dict(source="image", asset="lamp")]),
            dict(id="halo", op="circle-bokeh", inputs=["plate"], amount=45, light=4),
        ]
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build()
        self.render(n=3, width=32, height=32)
        output = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 32, 32, 4)[1]
        self.assertGreater(output[15, 11, 0], 0)
        self.assertEqual(output[15, 11, 0], output[15, 11, 3])
        self.assertFalse(output[:, :, 1:3].any())
        self.assertFalse(output[0, 0].any())

    def test_disabled_and_one_pixel_input(self):
        for amount in (0, 79):
            self.recipe["graph"] = [dict(id="halo", op="circle-bokeh", amount=amount)]
            self.build(replace=True)
            self.assertEqual(self.render(n=3, width=1, height=1)[1], A)

    def test_reject_unsupported_settings(self):
        for params in (dict(amount=80), dict(quality=-1), dict(dark=5), dict(light=7),
                       dict(region=1.1)):
            self.recipe["graph"] = [dict(id="halo", op="circle-bokeh", **params)]
            with self.subTest(params=params), self.assertRaises(ValueError):
                self.build(replace=True)
