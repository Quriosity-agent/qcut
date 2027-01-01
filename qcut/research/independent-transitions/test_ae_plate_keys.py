"""Keying, tone and vignette checks on generated plates."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class PlateKeyTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def apply(self, op, **fields):
        self.recipe["graph"] = [dict(id="result", op=op, **fields)]
        self.build(replace=True)
        return self.render(width=17, height=17, n=5)[2]

    def test_grayscale_preserves_luminance(self):
        self.assertEqual(self.apply("tone"), (66, 66, 66, 255))
        self.assertEqual(self.apply("tone", inputs=["B"]), (35, 35, 35, 255))

    def test_key_keeps_saturated_pixels_and_removes_the_key(self):
        for white in (True, False):
            self.assertEqual(self.apply("neutral-key", white=white), A)
            self.assertEqual(self.apply("neutral-key", white=white, smoothness=.2), A)
            self.recipe["graph"] = [
                dict(id="mono", op="tone"),
                dict(id="key", op="neutral-key", white=white, inputs=["mono"]),
            ]
            self.build(replace=True)
            expected = (66, 66, 66, 255) if white else (0, 0, 0, 0)
            self.assertEqual(self.render(n=5)[2], expected)

    def test_soft_key_threshold_and_peak_weight(self):
        self.assertEqual(self.apply("soft-key", lower=.8), (0, 0, 0, 0))
        self.assertEqual(self.apply("soft-key", intensity=0), (*A[:3], 180))
        self.assertEqual(self.apply("soft-key", intensity=1), (*A[:3], 67))

    def test_soft_key_normalizes_opposite_sobel_taps_before_thresholding(self):
        self.recipe["graph"] = [dict(id="result", op="soft-key", intensity=0)]
        self.build()
        source = np.full((1080, 1080, 4), 255, np.uint8)
        # At 1.5 texels, these two stencils have the same squared Sobel
        # magnitude in byte space. Normalized taps put only the first above .9.
        a = source[10:15, 10:15, :3]
        a[:2, :2] = [[139], [140]]
        a[:2, 2] = 225
        a[2, :2] = [[229], [230]]
        b = source[10:15, 20:25, :3]
        b[:2, :2] = [[172], [173]]
        b[2, :2] = 198
        b[3:, :2] = 213
        a[2, 2] = b[2, 2] = 48
        output = self.render_frames(source, source, n=3)
        self.assertEqual(output[1, 12, 12, 3], 24)
        self.assertEqual(output[1, 12, 22, 3], 48)

    def test_scaled_soft_key_blends_before_quantizing_coverage(self):
        self.recipe["graph"] = [
            dict(id="key", op="soft-key", inputs=["B"], intensity=1),
            dict(id="over", op="window", inputs=["A", "key"], pose=dict(width=2)),
        ]
        self.build()
        base = np.full((2, 4, 4), (0, 0, 0, 255), np.uint8)
        source = base.copy()
        source[:, 0, 0] = 3
        # The first output texel sees 1/4 of a red texel with alpha 1/255.
        result = self.render_frames(base, source, n=3)
        np.testing.assert_array_equal(result[1, 0, :, 0], [1, 0, 0, 0])
        np.testing.assert_array_equal(result[1, :, :, 3], 255)

    def test_vignette_corner_follows_exposure(self):
        fields = dict(tint=[0, 0, 1], midpoint=.5, rounding=.2)
        self.assertEqual(self.apply("vignette", amount=0, **fields), A)
        blue = self.apply("vignette", amount=.2, **fields)
        self.assertGreater(blue[2], A[2])
        self.assertLess(blue[0], A[0])
        self.assertEqual(blue[3], A[3])

    def test_reject_ambiguous_or_out_of_range_parameters(self):
        for fields in [
            dict(op="vignette", tint=[0, 1]),
            dict(op="vignette", tint=[0, 1, 1.5]),
            dict(op="soft-key", lower=.7, upper=.7),
            dict(op="soft-key", edge=0),
            dict(op="neutral-key", white=1),
            dict(op="neutral-key", white=True, smoothness=1.1),
        ]:
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                self.apply(**fields)

    def test_neutral_key_smooths_on_the_portrait_surface(self):
        plate = np.full((8, 320, 4), 255, np.uint8)
        plate[:, :160, :3] = 0
        self.recipe["graph"] = [
            dict(id="plate", op="layers", layers=[dict(source="image", asset="gray")]),
            dict(id="key", op="neutral-key", inputs=["plate"], white=True, smoothness=.2),
        ]
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build()
        self.render(width=320, height=8, n=3)
        pixels = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 8, 320, 4)
        self.assertEqual(pixels[1, 4, 157:163, 3].tolist(), [255, 253, 185, 40, 0, 0])

    def test_neutral_key_limits_high_mask_coverage(self):
        plate = np.full((8, 8, 4), (76, 76, 76, 255), np.uint8)
        self.recipe["graph"] = [
            dict(id="plate", op="layers", layers=[dict(source="image", asset="gray")]),
            dict(id="key", op="neutral-key", inputs=["plate"], white=True),
        ]
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build()
        self.assertEqual(self.render(n=3, width=8, height=8)[1], (54, 54, 54, 182))

    def test_darker_color_preserves_entire_rgb_triplet(self):
        for inputs in (["A", "B"], ["B", "A"]):
            pixel = self.apply("blend", mode="darker-color", inputs=inputs)
            self.assertEqual(pixel, B)
        mixed = self.apply("blend", mode="darker-color", opacity=.5)
        self.assertEqual(mixed, (90, 20, 100, 255))

    def test_darker_color_compares_close_rec601_luminance(self):
        # The red plate has luma 38.160 and the green plate 38.155.
        red, green = (120, 0, 20, 255), (0, 65, 0, 255)
        self.recipe["graph"] = [dict(id="art", op="blend", mode="darker-color")]
        self.build()
        for pair in ((red, green), (green, red)):
            self.assertEqual(self.render(n=5, colors=pair)[2], green)

    def test_scaled_cover_can_clip_instead_of_smearing(self):
        plate = np.full((4, 4, 4), B, np.uint8)
        layer = dict(source="image", asset="plate", scale=.5, crop="cover-clip")
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.assertEqual(self.apply("layers", layers=[layer], base="A"), A)
        pixels = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 17, 17, 4)
        self.assertEqual(tuple(pixels[2, 8, 8]), B)
