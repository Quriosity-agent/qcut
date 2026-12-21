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
