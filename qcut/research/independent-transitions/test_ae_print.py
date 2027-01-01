"""Pre-rasterized paper edges, halftone sampling and deterministic color grain."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class PrintTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")

    def frames(self, graph, width=17, height=11):
        self.recipe["graph"] = graph
        self.build(replace=True)
        self.render(width=width, height=height, n=5)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, height, width, 4)

    def test_seed_is_independent_of_time_and_zero_is_identity(self):
        _, first, zero, second, _ = self.frames([
            dict(id="grain", op="print-grain", inputs=["A"], amount=[[0, .7, "hold"], [.4, 0, "hold"], [.6, .7]])
        ])
        self.assertTrue((zero == A).all())
        self.assertGreater(first[:, :, 0].std(), 10)
        self.assertTrue((first[:, :, 3] == 255).all())
        np.testing.assert_array_equal(first, second)

    def test_paper_hash_matches_full_frame_grain(self):
        self.recipe["graph"] = [dict(id="grain", op="print-grain", inputs=["A"], amount=.25)]
        self.build()
        # Edge samples from the direct Metal paper pass on a constant plate.
        for width, height, expected in [
            (256, 144, [[73, 94, 5], [6, 99, 164], [0, 148, 163]]),
            (180, 320, [[92, 86, 154], [99, 99, 172], [57, 105, 170]]),
            (57, 31, [[83, 69, 62], [94, 143, 95], [62, 124, 71]]),
        ]:
            with self.subTest(width=width, height=height):
                source = np.full((height, width, 4), (80, 110, 140, 255), np.uint8)
                result = self.render_frames(source, source, n=3)[1]
                np.testing.assert_array_equal(result[[0, height // 2, -1], -1, :3], expected)

    def test_halftone_rounds_the_reduced_grid_before_screening(self):
        strip = np.full((2, 8, 4), 255, np.uint8)
        strip[..., :3] = np.array([0, 128, 0, 40, 189, 0, 133, 0])[:, None]
        self.recipe["graph"] = [dict(id="ink", op="print-dots", inputs=["A"],
                                     frequency=2, softness=.45, quality=.375)]
        self.build()
        dots = self.render_frames(strip, strip, n=3)[1]
        # All taps land at dot centers. The 3x1 intermediate is [107, 115, 111].
        expected = [240, 241, 243, 245, 246, 245, 244, 244]
        np.testing.assert_array_equal(dots[..., 0], [expected, expected])

    def test_vertical_reduction_retains_row_order_and_both_ink_polarities(self):
        source = np.full((8, 8, 4), 255, np.uint8)
        source[:4, :, :3] = 0
        # All taps hit dot centers. The two middle rows interpolate 25% and 75% white.
        for inverse, first_white in ((False, 3), (True, 5)):
            with self.subTest(inverse=inverse):
                self.recipe["graph"] = [dict(id="ink", op="print-dots", inputs=["A"],
                                             frequency=8, quality=.5, inverse=inverse)]
                self.build(replace=True)
                image = self.render_frames(source, source, n=3)[1]
                expected = np.full_like(source, 255)
                expected[:first_white, :, :3] = 0
                np.testing.assert_array_equal(image, expected)

    def test_fractional_frequency_keeps_centered_grid_origin(self):
        source = np.full((1, 1, 4), (128, 128, 128, 255), np.uint8)
        self.recipe["graph"] = [dict(id="ink", op="print-dots", inputs=["A"], frequency=1.5)]
        self.build()
        pixel = self.render_frames(source, source, n=3)[1, 0, 0]
        self.assertEqual(tuple(pixel), (0, 0, 0, 255))

    def test_halftone_uses_straight_luma_and_keeps_coverage(self):
        for w, h in ((1, 1), (23, 1), (17, 29)):
            gray = np.full((h, w, 4), (64, 64, 64, 128), np.uint8)
            with patch("import_ae_media.media_frames", return_value=[gray]):
                screen = self.frames([
                    dict(id="sheet", op="layers", layers=[dict(source="image", asset="sheet")]),
                    dict(id="dots", op="print-dots", inputs=["sheet"], frequency=7,
                         angle=45, quality=.35, softness=.25),
                ], w, h)[2]
            self.assertTrue((screen[:, :, 3] == 128).all())
            self.assertTrue((screen[:, :, :3] <= 128).all())
            if w > 1:
                self.assertGreater(screen[:, :, 1].std(), 10)

    def test_print_camera_mirrors_before_coverage(self):
        screen = dict(id="ink", op="print-dots", inputs=["A"], frequency=4)
        card = dict(id="card", op="window", inputs=["ink", "B"], mirror=True,
                    pose=dict(width=.5, height=.5, degrees=-3))
        grain = dict(id="grain", op="print-grain", inputs=["card"], amount=0)
        for width, height in ((48, 32), (32, 48)):
            image = self.frames([screen, card, grain], width, height)[2]
            np.testing.assert_array_equal(image, np.full_like(image, B))
            clipped = self.frames([screen, dict(card, mirror=False), grain], width, height)[2]
            np.testing.assert_array_equal(clipped[height // 2, width // 2], B)
            self.assertFalse(np.array_equal(clipped[0, 0], B))

    def test_print_projection_returns_rows_in_canvas_order(self):
        self.recipe["graph"] = [
            dict(id="ink", op="print-dots", inputs=["A"], frequency=3),
            dict(id="card", op="window", inputs=["ink", "B"], mirror=True,
                 pose=dict(width=1, height=1)),
            dict(id="grain", op="print-grain", inputs=["card"], amount=0),
        ]
        self.build()
        for height, width in ((11, 17), (17, 11)):
            y, x = np.indices((height, width), dtype=np.uint8)
            source = np.stack((13 * x, 11 * y, x + y, np.full_like(y, 255)), axis=-1)
            output = self.render_frames(source, source, n=3)[1]
            np.testing.assert_array_equal(output, source)

    def test_half_width_uses_output_dimensions_at_both_aspects(self):
        tile = np.full((3, 3, 4), 255, np.uint8)
        for w, h in ((16, 8), (8, 16)):
            layer = dict(source="image", asset="edge", crop="frame", motion=dict(width=.5, height=1))
            with patch("import_ae_media.media_frames", return_value=[tile]):
                sheet = self.frames([dict(id="paper", op="layers", layers=[layer])], w, h)[1]
            expected = np.zeros_like(sheet)
            expected[:, w // 4:3 * w // 4] = 255
            np.testing.assert_array_equal(sheet, expected)

    def test_six_small_masks_but_no_extra_decoded_budget(self):
        from import_ae_media import collect_textures
        layers = [dict(source="image", asset=str(k)) for k in range(7)]
        keys = collect_textures(layers[:6], graph=True)
        self.assertEqual(len(keys), 6)
        with self.assertRaises(ValueError):
            collect_textures(layers, graph=True)
        with self.assertRaises(ValueError):
            collect_textures(layers[:5])
        with self.assertRaises(ValueError):
            collect_textures(layers[:6], graph=True, pixel_counts=dict.fromkeys(keys, 4096**2))

    def test_invalid_print_parameters(self):
        for op, props in [("print-grain", {"amount": 1.1}), ("print-dots", {"frequency": 0}),
                          ("print-dots", {"frequency": 5, "quality": 0}),
                          ("print-dots", {"frequency": 5, "inverse": "off"})]:
            with self.assertRaises(ValueError):
                self.frames([dict(id="ink", op=op, inputs=["A"], **props)])
