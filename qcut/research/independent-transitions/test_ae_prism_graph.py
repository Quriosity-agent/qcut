"""Channel, prism and aperture passes on generated input textures."""

import unittest
from unittest.mock import patch

from test_ae_media import A, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class PrismGraphTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def sample(self, plate, op, **params):
        h, w, _ = plate.shape
        self.recipe["graph"] = [
            dict(id="frame", op="layers", layers=[dict(source="image", asset="plate")]),
            dict(id="result", op=op, inputs=["frame"], **params),
        ]
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build(replace=True)
        self.render(width=w, height=h, n=3)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, h, w, 4)[1]

    def test_channel_offsets_pin_edges_and_peak_at_center(self):
        plate = np.repeat(np.arange(256, dtype=np.uint8)[None, :, None], 256, axis=0)
        plate = np.repeat(plate, 4, axis=2)
        plate[:, :, 3] = 255
        result = self.sample(plate, "rgb-offset", dx=.16)
        self.assertEqual(tuple(result[40, 0]), (0, 0, 0, 255))
        self.assertEqual(tuple(result[40, 128]), (138, 128, 118, 255))
        self.assertEqual(tuple(result[40, 255]), (255, 255, 255, 255))

    def test_cut_operates_on_straight_luminance(self):
        plate = np.full((4, 4, 4), 255, np.uint8)
        plate[0] = [134, 153, 177, 255]
        plate[1] = [80, 80, 80, 128]
        plate[2] = [0, 0, 0, 0]
        result = self.sample(plate, "luma-cut", black=150)
        self.assertEqual(tuple(result[0, 0]), (134, 153, 177, 255))
        self.assertFalse(result[1:].any())

    def test_cut_keeps_fractional_coverage_just_above_black(self):
        plate = np.full((3, 4, 4), 255, np.uint8)
        for row, gray in enumerate((99, 100, 101)):
            plate[row, :, :3] = gray
        result = self.sample(plate, "luma-cut", black=100 - 255 * .000005)
        np.testing.assert_array_equal(result[0], plate[0])
        np.testing.assert_allclose(result[1, 0], (50, 50, 50, 128), atol=2)
        self.assertFalse(result[2].any())

    def test_prism_resolves_filtered_half_steps_in_normalized_space(self):
        for base, stripe, expected in ((0, 19, 2), (255, 236, 253)):
            with self.subTest(base=base):
                plate = np.full((64, 64, 4), (0, 0, base, 255), np.uint8)
                plate[:, 46, 2] = stripe
                result = self.sample(plate, "radial-prism", amount=.25)
                # A 20/256 texel shift produces a 1.484375-byte difference before Q4 filtering.
                self.assertEqual(tuple(result[31, 47]), (0, 0, expected, 255))

    def test_prisms_retain_flat_color_on_small_targets(self):
        plate = np.full((3, 5, 4), A, np.uint8)
        for op, amount in (("spin-prism", .25), ("radial-prism", 4)):
            with self.subTest(op=op):
                self.assertTrue(np.array_equal(self.sample(plate, op, amount=amount), plate))

    def test_fixed_density_preserves_edge_sampling_at_partial_strength(self):
        plate = np.zeros((64, 256, 4), np.uint8)
        plate[:, :, 3] = 255
        plate[:, 224:, :3] = 255
        for op, expected in (("fixed-radial-prism", (69, 13, 0, 255)),
                             ("radial-prism", (147, 1, 0, 255))):
            with self.subTest(op=op):
                result = self.sample(plate, op, amount=.3)
                np.testing.assert_allclose(result[32, 223], expected, atol=1)

    def test_spin_prism_uses_asymmetric_angular_falloff(self):
        plate = np.zeros((64, 256, 4), np.uint8)
        plate[:, :, 3] = 255
        plate[:, 224:, :3] = 255
        result = self.sample(plate, "spin-prism", amount=.125)
        np.testing.assert_allclose(result[13, 223], (78, 41, 10, 255), atol=1)

    def test_exposure_samples_the_reduced_prism_before_rounding(self):
        # The 2x1 prism spans two flat colors. At the center the gain doubles half steps.
        plate = np.full((2, 5, 4), (4, 51, 92, 255), np.uint8)
        plate[:, 3:, :3] += 1
        self.recipe["graph"] = [
            dict(id="prism", op="spin-prism", amount=.125),
            dict(id="gain", op="exposure", inputs=["prism"], amount=2.2, start=.25, stop=.75),
        ]
        self.build()
        frames = self.render_frames(plate, plate, n=9)
        for i, color in ((1, (4, 52, 92, 255)), (2, (9, 103, 185, 255)),
                         (5, (9, 103, 185, 255)), (6, (4, 52, 92, 255))):
            with self.subTest(frame=i):
                self.assertEqual(tuple(frames[i, 0, 2]), color)

    def test_trim_keeps_green_above_cut_until_after_midpoint(self):
        plate = np.full((4, 4, 4), (0, 255, 0, 255), np.uint8)
        black = [[.466667, 100], [.5, 150], [.666667, 150]]
        self.assertTrue(np.array_equal(self.sample(plate, "luma-cut", black=black), plate))
        self.recipe["trim"] = .00001
        self.assertFalse(self.sample(plate, "luma-cut", black=black).any())

    def test_adaptive_aperture_and_sharpen(self):
        plate = np.zeros((96, 96, 4), np.uint8)
        plate[:, :, 3] = 255
        plate[46:50, 46:50, :3] = 180
        self.assertTrue(np.array_equal(self.sample(plate, "adaptive-bokeh", amount=0), plate))
        blurred = self.sample(plate, "adaptive-bokeh", amount=40, light=4)
        self.assertGreater(blurred[43, 48, 0], 0)
        sharp = self.sample(plate, "unsharp", strength=.4)
        self.assertGreater(sharp[46, 46, 0], 180)

    def test_reject_invalid_filter_ranges(self):
        for op, params in [
            ("spin-prism", dict(amount=.26)), ("radial-prism", dict(amount=4.1)),
            ("fixed-radial-prism", dict(amount=-.01)),
            ("rgb-offset", dict(dy=-1.01)), ("luma-cut", dict(black=256)),
            ("unsharp", dict(radius=-1)), ("adaptive-bokeh", dict(quality=1.1)),
        ]:
            self.recipe["graph"] = [dict(id="result", op=op, **params)]
            with self.subTest(op=op), self.assertRaises(ValueError):
                self.build(replace=True)
