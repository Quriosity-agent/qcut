"""Synthetic checks for animated shutter, moving optics and displacement fields."""

import unittest

from test_ae_media import A, B, MediaFixture, np

PATH = [[0, 1, .25, .1, .75, .9, .8, .9, .7, .75, .6, .5, .5, .5]]


class RingOpticsTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def test_moving_lens_and_prism_preserve_constant_inputs(self):
        self.recipe["graph"] = [
            dict(id="shutter", op="stretch-shutter", scaleX=[[0, 1], [1, 1.5]],
                 aperture=[[0, 0], [.5, .6], [1, 0]], stop=.5),
            dict(id="join", op="blend", inputs=["shutter", "B"], start=.5),
            dict(id="lens", op="moving-lens", path=PATH, fov=120, inputs=["join"]),
            dict(id="prism", op="ring-prism", scale=1.5, amount=1, inputs=["lens"]),
            dict(id="zoom", op="moving-zoom", amount=.25, path=PATH, inputs=["prism"]),
        ]
        self.build()
        for width, height in ((1, 1), (9, 15), (16, 9)):
            self.assertEqual(self.render(width=width, height=height), [A] * 4 + [B] * 5)

    @unittest.skipIf(np is None, "Requires Pillow and NumPy")
    def test_empty_displacement_field(self):
        from PIL import Image

        Image.new("RGBA", (3, 7), (0, 0, 0, 255)).save(self.seq / "field_0.png")
        self.recipe["graph"] = [
            dict(id="ring", op="ring-wave", inputs=["B"], amount=1.4,
                 layers=[dict(source="image", asset="test")]),
        ]
        self.build()
        for width, height in ((1, 1), (13, 9), (9, 13)):
            self.assertEqual(self.render(width=width, height=height), [A] + [B] * 8)

    def test_reject_invalid_moving_optics(self):
        for node in [
            dict(op="moving-lens", path=PATH, fov=151),
            dict(op="moving-zoom", path=[], amount=.2),
            dict(op="ring-wave", layers=[]),
            dict(op="ring-prism", scale=.5, amount=1),
            dict(op="stretch-shutter", aperture=[[0, 0], [1, 1.1]]),
        ]:
            self.recipe["graph"] = [dict(id="bad", **node)]
            with self.subTest(node=node), self.assertRaises(ValueError):
                self.build()


if __name__ == "__main__":
    unittest.main()
