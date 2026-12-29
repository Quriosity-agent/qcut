"""Synthetic signal LUT interpolation and channel glow composition."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class SignalFilterTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")
        self.recipe["graph"] = [dict(id="grade", op="signal-filter", inputs=["B"])]
        self.lut = self.resource.parent / "effects/LumiGlitchSignal/image/filter.png"
        self.lut.parent.mkdir(parents=True)

    def test_isolated_plate_fades_before_byte_conversion(self):
        from PIL import Image

        plate = Image.new("RGB", (2, 1), (0, 6, 10))
        plate.putpixel((1, 0), (1, 6, 11))
        plate.save(self.seq / "frame.png")
        layer = dict(source="image", asset="test", crop="stretch", fade=[0, 0, .75, .75])
        self.recipe["graph"] = [dict(id="map", op="layers", layers=[layer])]
        self.build()
        self.assertEqual(self.render(n=3, width=1, height=1), [A, (0, 5, 8, 191), B])
        self.recipe["graph"][0]["base"] = "A"
        self.build(replace=True)
        self.assertEqual(self.render(n=3, width=1, height=1)[1], (46, 10, 8, 255))

    def test_signal_lut_keeps_four_fractional_bits(self):
        from PIL import Image

        table = Image.new("RGB", (512, 512), (1, 0, 0))
        table.putpixel((1, 0), (2, 0, 0))
        table.save(self.lut)
        self.recipe["graph"][0]["amount"] = 1
        self.build()
        # The first slice interpolates to 1 + 126/256, rounded to 1.5 before output.
        result = self.render(n=3, colors=(A, (2, 0, 0, 255)))
        self.assertEqual(result[1], (2, 0, 0, 255))

    def test_analog_box_preserves_texture_order_before_dispersion(self):
        from PIL import Image

        Image.new("RGB", (512, 512)).save(self.lut)
        self.recipe["graph"] = [dict(id="signal", op="analog-signal", dispersion=1.5)]
        self.build()
        # An odd long axis isolates the center texel. The seven-tap mean lands at
        # 81.5 and resolves to 81 in X, 82 in Y before dispersion amplifies it.
        stripe = np.full((180, 183, 4), 255, np.uint8)
        stripe[:, :91, :3] = 83
        stripe[:, 91, :3] = 80
        stripe[:, 92:, :3] = 91
        horizontal = self.render_frames(stripe, stripe, n=3)
        self.assertEqual(tuple(horizontal[1, 90, 91]), (92, 88, 86, 255))
        upright = stripe.transpose(1, 0, 2)
        vertical = self.render_frames(upright, upright, n=3)
        self.assertEqual(tuple(vertical[1, 91, 90]), (50, 50, 50, 255))

    def test_blue_slices_and_gain(self):
        from PIL import Image

        y, x = np.indices((512, 512))
        table = np.stack([4 * (x % 64), 4 * (y % 64), 4 * ((y // 64) * 8 + x // 64)], axis=-1)
        Image.fromarray(table.astype(np.uint8)).save(self.lut)
        self.recipe["graph"][0]["amount"] = [[0, 0, "hold"], [.5, 1]]
        self.build()
        for width, height in [(1, 1), (13, 9), (10, 16)]:
            with self.subTest(size=(width, height)):
                result = self.render(width=width, height=height, n=5)
                self.assertEqual(result, [A, B, (0, 20, 198, 255), (0, 20, 198, 255), B])

    def test_glow_applies_independent_rgb_thresholds(self):
        self.recipe["graph"] = [
            dict(id="bloom", op="channel-glow", threshold=.5, amount=.2),
            dict(id="prism", op="fixed-radial-prism", inputs=["bloom"], amount=1.5),
        ]
        self.build()
        self.assertEqual(self.render(n=3)[1], (231, 20, 0, 255))

    def test_refuse_missing_or_malformed_cube(self):
        from PIL import Image
        from import_ae_media import is_asset_free

        self.assertFalse(is_asset_free(self.recipe))
        with self.assertRaises(FileNotFoundError):
            self.build()
        Image.new("RGBA", (511, 512)).save(self.lut)
        with self.assertRaises(ValueError):
            self.build()

    def test_invalid_graph_parameters(self):
        for op, key in [("channel-glow", "amount"), ("channel-glow", "threshold"),
                        ("signal-filter", "amount")]:
            self.recipe["graph"] = [{"id": "bad", "op": op, key: 1.1}]
            with self.subTest(op=op, key=key), self.assertRaises(ValueError):
                self.build()

    def test_analog_mixed_gain_and_both_dispersion_ranges(self):
        from PIL import Image
        from import_ae_media import is_asset_free

        Image.new("RGB", (512, 512), (60, 40, 140)).save(self.lut)
        self.recipe["graph"][0].update(
            op="analog-signal", amount=[[0, 0, "hold"], [.5, 1.2]],
            dispersion=[[0, .3, "hold"], [.5, 1.5]], quality=.8, sharpen=.01, strength=0,
        )
        self.assertFalse(is_asset_free(self.recipe))
        self.build()
        for size in [(1, 1), (17, 9), (8, 12)]:
            with self.subTest(size=size):
                result = self.render(width=size[0], height=size[1], n=5)
                self.assertEqual(result, [A, B, (72, 44, 128, 255), (72, 44, 128, 255), B])

    def test_fringe_compares_rgb_differences_on_equal_slopes(self):
        from PIL import Image

        Image.new("RGB", (512, 512)).save(self.lut)
        self.recipe["graph"] = [dict(id="edge", op="analog-signal", strength=0)]
        self.build()
        frame = np.full((180, 180, 4), 255, np.uint8)
        frame[:, :, :3] = np.where(np.arange(180)[:, None] // 8 % 2, 210, 40)
        output = self.render_frames(frame, frame, n=3)
        np.testing.assert_array_equal(
            output[1, 90, 7:10, :3], [[89, 69, 97], [162, 137, 172], [200, 174, 209]]
        )

    def test_analog_edges_respond_to_signal_strength(self):
        from PIL import Image

        Image.new("RGB", (512, 512)).save(self.lut)
        y, x = np.indices((96, 128))
        pattern = ((x // 6 + y // 10) % 2 * 255).astype(np.uint8)
        Image.fromarray(pattern).save(self.seq / "0.png")
        self.recipe["graph"] = [
            dict(id="plate", op="layers", layers=[dict(source="image", asset="test")]),
            dict(id="fringe", op="analog-signal", inputs=["plate"], dispersion=.3,
                 strength=[[0, 1, "hold"], [.5, 0]]),
        ]
        self.build()
        self.render(width=128, height=96, n=5)
        pixels = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, -1, 4)
        self.assertFalse(np.array_equal(pixels[1], pixels[2]))
        np.testing.assert_array_equal(pixels[2], pixels[3])
        self.assertTrue((pixels[:, :, 3] == 255).all())

    def test_expired_map_reads_backing(self):
        self.recipe["graph"] = [dict(id="map", op="bridge-backing", start=.5)]
        self.build()
        self.assertEqual(self.render(n=5), [A, A, B, B, B])

    def test_analog_rejects_invalid_tracks(self):
        for key, value in [("strength", -1), ("quality", 1.01), ("sharpen", .11),
                           ("dispersion", 2.01), ("amount", 1.21)]:
            self.recipe["graph"] = [{"id": "bad", "op": "analog-signal", key: value}]
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.build()

    def test_hue_noise_preserves_lightness_and_varies_by_row(self):
        from PIL import Image

        Image.new("RGB", (512, 512)).save(self.lut)
        self.recipe["graph"] = [dict(id="hue", op="analog-signal", hueNoise=[[0, 0, "hold"], [.5, 1]])]
        self.build()
        self.render(width=16, height=96, n=5)
        pixels = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 96, 16, 4)
        self.assertTrue((pixels[1] == A).all())
        self.assertTrue((pixels[2] == pixels[2, :, :1]).all())
        self.assertGreater(np.unique(pixels[2, :, 0, 0]).size, 8)
        first_row = pixels[2, 0, 0, :3].astype(int)
        self.assertAlmostEqual(first_row.min() + first_row.max(), 180, delta=1)
        np.testing.assert_array_equal(pixels[2], pixels[3])
        self.assertTrue((pixels[2, :, 0, 3] == 255).all())

    def test_soft_glow_selects_a_band_and_preserves_empty_masks(self):
        self.recipe["graph"] = [
            dict(id="glow", op="soft-glow", low=.5, high=[[0, .4, "hold"], [.5, .75]]),
        ]
        self.build()
        result = self.render(n=5, width=16, height=16)
        self.assertEqual(result[1], A)
        np.testing.assert_allclose(result[2], (208, 30, 0, 255), atol=1)
        self.assertEqual(result[2], result[3])

    def test_alpha_dilation_expands_one_pixel(self):
        from PIL import Image

        image = Image.new("RGBA", (60, 60))
        image.putpixel((30, 30), (255, 255, 255, 255))
        image.save(self.seq / "0.png")
        self.recipe["graph"] = [
            dict(id="plate", op="layers", layers=[dict(source="image", asset="test")]),
            dict(id="dilate", op="dilate-alpha", inputs=["plate"], radius=[[0, 0, "hold"], [.5, 15]]),
        ]
        self.build()
        self.render(width=60, height=60, n=5)
        pixels = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 60, 60, 4)
        self.assertEqual(np.count_nonzero(pixels[1, :, :, 3]), 1)
        self.assertEqual(pixels[2, 33, 22, 3], 255)
        self.assertEqual(pixels[2, 4, 30, 3], 0)

    def test_hue_glow_and_dilation_limits(self):
        for op, key, value in [("analog-signal", "hueNoise", 1.1), ("dilate-alpha", "radius", -1),
                               ("soft-glow", "radius", 0), ("soft-glow", "low", 1)]:
            self.recipe["graph"] = [{"id": "bad", "op": op, key: value}]
            with self.subTest(op=op, key=key), self.assertRaises(ValueError):
                self.build()
