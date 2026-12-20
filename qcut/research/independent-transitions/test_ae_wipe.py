"""Synthetic wipe, animated light, and refraction regressions through the pack CLI."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class WipeTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def frame(self, op, *, width=17, height=17, **fields):
        self.recipe["graph"] = [dict(id="result", op=op, **fields)]
        self.build(replace=True)
        self.render(n=5, width=width, height=height)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, height, width, 4)[2]

    def test_linear_wipe_axis_rotation_and_aspect_override(self):
        level = self.frame("linear-wipe", progress=.5, feather=.1)
        self.assertEqual(tuple(level[0, 8]), B)
        self.assertEqual(tuple(level[-1, 8]), A)
        self.assertTrue(85 < level[8, 8, 0] < 95)
        side = self.frame("linear-wipe", progress=.5, rotation=90)
        self.assertEqual(tuple(side[8, 0]), A)
        self.assertEqual(tuple(side[8, -1]), B)
        options = dict(progress=1, wideProgress=[[0, 1], [.5, 0]], rotation=108)
        self.assertEqual(tuple(self.frame("linear-wipe", width=18, **options)[8, 8]), B)
        self.assertEqual(tuple(self.frame("linear-wipe", width=17, **options)[8, 8]), A)

    def test_circle_center_and_soft_edge_scale_with_short_side(self):
        params = dict(progress=.5, feather=.35)
        image = self.frame("circle-wipe", **params)
        self.assertEqual(tuple(image[8, 8]), B)
        self.assertEqual(tuple(image[0, 0]), A)
        self.assertTrue(0 < image[8, 1, 0] < A[0])
        larger = self.frame("circle-wipe", width=51, height=51, **params)
        np.testing.assert_allclose(larger[1::3, 1::3], image, atol=1)
        self.assertEqual(tuple(self.frame("circle-wipe", progress=1)[8, 8]), A)

    def test_exposure_uses_gamma_corrected_stops_and_clamps(self):
        result = self.frame("exposure", inputs=["B"], amount=[[0, 0], [.5, 2.2]])
        self.assertEqual(tuple(result[0, 0]), (0, 40, 255, 255))

    def test_flat_surface_and_distant_light(self):
        plain = self.frame("caustics", width=1, height=1, caustic=.3, quality=.01, smooth=100)
        self.assertEqual(tuple(plain[0, 0]), A)
        bright = self.frame("caustics", width=13, height=19, light=.5, distant=True)
        self.assertEqual(tuple(bright[0, 0]), (255, 109, 89, 255))

    def test_moving_height_map_and_filename(self):
        from PIL import Image
        assets = self.resource / "images"
        assets.mkdir()
        data = np.zeros((47, 83, 4), np.uint8)
        data[..., 3] = 255
        data[:, 41:, :3] = 255
        Image.fromarray(data).save(assets / "test+.png")
        self.recipe["graph"] = [
            dict(id="plate", op="layers", layers=[dict(source="image", asset="test+.png")]),
            dict(id="wet", op="caustics", inputs=["plate", "plate"], quality=.5,
                 smooth=3, height=[[0, 0, "hold"], [.5, .5]]),
        ]
        self.build()
        self.render(n=5, width=83, height=47)
        frames = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 47, 83, 4)
        np.testing.assert_array_equal(frames[1], data)
        self.assertGreater(np.count_nonzero(frames[1] != frames[2]), 0)
        np.testing.assert_array_equal(frames[2], frames[3])

    def test_reject_invalid_tracks_and_settings(self):
        for op, fields in [
            ("linear-wipe", dict(rotation=361)),
            ("circle-wipe", dict(progress=[[0, 0], [1, 2]])),
            ("linear-wipe", dict(wideProgress=1.1)),
            ("exposure", dict(amount=float("nan"))),
            ("caustics", dict(quality=0)),
            ("caustics", dict(lamp=[1])),
            ("caustics", dict(distant=1)),
            ("caustics", dict(smooth=-1)),
            ("caustics", dict(refract=0)),
        ]:
            with self.subTest(op=op, fields=fields), self.assertRaises(ValueError):
                self.frame(op, **fields)
