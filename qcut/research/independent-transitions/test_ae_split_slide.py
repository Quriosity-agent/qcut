"""Vertical motion, shutter sampling and edge treatment without local footage."""

import unittest

from test_ae_media import A, B, MediaFixture


class SplitSlideTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")
        self.slide = dict(id="scroll", op="split-slide", travelA=0, travelB=0)
        self.recipe["graph"] = [self.slide]

    def test_fractional_shutter_gain_and_handoff(self):
        self.slide.update(travelA=[[0, 0, "hold"], [.5, 1]],
                          travelB=[[0, 0, "hold"], [.5, 1]])
        self.build()
        for width, height in ((1, 1), (7, 11), (12, 5)):
            result = self.render(width=width, height=height)
            self.assertEqual(result[0], A)
            self.assertEqual(result[1:4], [(182, 20, 0, 255)] * 3)
            self.assertEqual(result[5:8], [(0, 20, 203, 255)] * 3)
            self.assertEqual(result[-1], B)

    def test_two_axis_linear_light_blur(self):
        self.slide.update(travelA=.0625, travelB=.0625)
        self.recipe["graph"].extend([
            dict(id="soften", op="gamma-blur-xy", inputs=["scroll"], amount=64),
            dict(id="warp", op="uniform-bulge", inputs=["soften"], height=.034),
        ])
        self.build()
        mid = self.render(width=16, height=16)[4]
        self.assertGreater(mid[0], 0)
        self.assertGreater(mid[2], 0)
        self.assertEqual(mid[3], 255)

    def test_reject_invalid_tracks(self):
        for invalid in (dict(travelA=-.1), dict(travelB=2), dict(scaleB=.9),
                        dict(scaleA=2.01), dict(travelA=None)):
            self.recipe["graph"] = [{**self.slide, **invalid}]
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                self.build()
        for op, field in (("gamma-blur-xy", dict(amount=65)), ("uniform-bulge", dict(height=-1))):
            self.recipe["graph"] = [dict(id="invalid", op=op, **field)]
            with self.subTest(op=op), self.assertRaises(ValueError):
                self.build()


if __name__ == "__main__":
    unittest.main()
