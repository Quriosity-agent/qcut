"""Graph timing, edge coverage and validation for animated pan/zoom."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class PanShutterTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def test_reflected_motion_only_during_active_window(self):
        self.recipe["graph"] = [
            dict(id="pan", op="pan-shutter", inputs=["B"], start=.25, stop=.75,
                 x=[[0, -2], [1, 3]], y=[[0, -3], [1, 1]], scale=[[0, .1], [1, 3]]),
            dict(id="overlay", op="blend", inputs=["A", "pan"]),
        ]
        self.build()
        self.assertEqual(self.render(), [A, A, B, B, B, B, A, A, B])

    def test_pan_exposure_uses_fractional_minimum_before_rounding(self):
        # A one-eighth pan covers 16 source pixels and exposes 55 uniform taps.
        preset = "ae-shake-dolly"
        self.recipe.update(id=preset, graph=[
            dict(id="pan", op="pan-shutter", inputs=["A"], lag=1, center=-1,
                 x=[[0, .5], [.125, .625]], aperture=1, samples=64),
        ])
        self.build()
        source = np.full((7, 128, 4), 255, np.uint8)
        source[:, 1::2, :3] = 0
        frame = self.render_frames(source, source, preset=preset)[4]
        positions = np.linspace(0, 16, 55)
        even = round(255 * np.abs(positions % 2 - 1).mean())
        self.assertTrue(np.all(frame[:, 16::2, :3] == even))
        self.assertTrue(np.all(frame[:, 17::2, :3] == 255 - even))
        self.assertTrue(np.all(frame[:, :, 3] == 255))

    def test_reject_invalid_exposure_parameters(self):
        for fields in (dict(samples=7), dict(samples=65), dict(samples=10.5),
                       dict(center=-2), dict(lag=-1), dict(aperture=2),
                       dict(x=-9), dict(y=9), dict(scale=0)):
            self.recipe["graph"] = [dict(id="pan", op="pan-shutter", **fields)]
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                self.build(replace=True)

    def test_intro_premultiplication_preserves_alpha(self):
        self.recipe["graph"] = [
            dict(id="blank", op="layers", base="clear"),
            dict(id="faded", op="blend", inputs=["blank", "A"], opacity=.5),
            dict(id="intro", op="premultiply", inputs=["faded"], stop=.5),
        ]
        self.build()
        frames = self.render()
        self.assertEqual(frames[1], (45, 5, 0, 128))
        self.assertEqual(frames[4], (90, 10, 0, 128))
