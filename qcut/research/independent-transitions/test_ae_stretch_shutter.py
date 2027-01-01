"""Independent axis motion, glow, and transparent handoffs in the AE graph."""

import json
import subprocess
import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class StretchShutterTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def render_pair(self, left, right):
        frames, height, width = 7, *left.shape[:2]
        a, b, out = (self.root / name for name in ("left", "right", "output"))
        a.write_bytes(left.tobytes() * 3)
        b.write_bytes(right.tobytes() * 4)
        subprocess.run([
            self.binary, "--preset", "ae-unit", "--frames", str(frames),
            "--width", str(width), "--height", str(height),
            "--input-a", a, "--input-b", b, "--output", out,
        ], env=self.env, check=True, timeout=15)
        return np.fromfile(out, np.uint8).reshape(frames, height, width, 4)

    def test_blue_lobe_retains_emission_beyond_matte(self):
        self.recipe["graph"] = [dict(id="glow", op="halo-glow", amount=1, width=.1)]
        self.build()
        stripe = np.zeros((96, 240, 4), dtype=np.uint8)
        stripe[:, :120] = 255
        pixel = self.render_pair(stripe, stripe)[3, 48, 146]
        self.assertEqual(pixel[3], 0)
        self.assertGreater(pixel[2], 0)

    def test_calendar_crossfade_restores_only_the_legacy_incoming_glow(self):
        from PIL import Image
        from import_ae_media import CATALOG

        preset = "ae-calendar-jump"
        recipes = json.loads(CATALOG.read_text(encoding="utf8"))
        self.recipe = next(entry for entry in recipes if entry["id"] == preset)
        version = self.recipe["packageHash"]
        black = np.full((1, 64, 4), (0, 0, 0, 255), np.uint8)
        gray = np.full_like(black, (153, 153, 153, 255))

        def run():
            package = self.root / self.recipe["resourceId"] / self.recipe["packageHash"]
            seq = package / "AmazingFeature" / "resource" / "seq" / "xlz"
            seq.mkdir(parents=True, exist_ok=True)
            Image.new("RGBA", (4, 4)).save(seq / "sheet.png")
            self.build(replace=True)
            return self.render_frames(black, gray, preset=preset, n=49)

        restored = run()
        self.recipe["packageHash"] = "a" * 32
        plain = run()
        np.testing.assert_array_equal(restored[:33], plain[:33])
        np.testing.assert_array_equal(restored[41:], plain[41:])
        # A reflected kernel preserves a flat field even when taller than the image.
        self.assertGreater(int(restored[34, 0, 0, 0]), int(plain[34, 0, 0, 0]) + 5)
        self.assertEqual(int(restored[34, 0, 0, 0]), int(restored[34, 0, 32, 0]))
        np.testing.assert_array_equal(restored[..., 3], plain[..., 3])

        self.recipe["packageHash"] = version
        clear = next(node for node in self.recipe["graph"] if node["id"] == "clear")
        clear["inputs"] = ["B", "A"]
        np.testing.assert_array_equal(run(), plain)

    def test_stretch_one_axis(self):
        self.recipe["graph"] = [dict(id="stretch", op="stretch-shutter", scaleX=2)]
        self.build()
        ramp = np.full((5, 5, 4), 255, dtype=np.uint8)
        ramp[:, :, 0] = np.arange(5) * 40
        ramp[:, :, 1] = np.arange(5)[:, None] * 40
        result = self.render_pair(ramp, ramp)
        np.testing.assert_array_equal(result[3, 2, :, 0], [40, 60, 80, 100, 120])
        np.testing.assert_array_equal(result[3, :, :, 1], ramp[:, :, 1])

    def test_uniform_color_and_active_windows(self):
        self.recipe["graph"] = [
            dict(id="stretch", op="stretch-shutter", inputs=["B"], start=.25, stop=.75,
                 scaleX=[[0, .5], [1, 2]], scaleY=[[0, 2], [1, .5]], y=[[0, -1], [1, 2]]),
            dict(id="over", op="blend", inputs=["A", "stretch"]),
            dict(id="zoom", op="fading-zoom", inputs=["over"], amount=.7),
            dict(id="halo", op="halo-glow", inputs=["zoom"], amount=.8, threshold=.9),
        ]
        self.build()
        self.assertEqual(self.render(), [A, A, B, B, B, B, A, A, B])

    def test_threshold_and_additive_gain(self):
        self.recipe["graph"] = [
            dict(id="glow", op="halo-glow", amount=.5, threshold=.9, exposure=.125,
                 start=.25, stop=.75),
        ]
        self.build()
        bright = (255, 40, 0, 255)
        self.assertEqual(self.render(), [A, A, bright, bright, bright, bright, A, A, B])

    def test_gamma_weighted_halo_spreads_beyond_the_bright_square(self):
        self.recipe["graph"] = [dict(id="glow", op="halo-glow", exposure=.125)]
        self.build()
        square = np.full((8, 8, 4), [0, 0, 0, 255], dtype=np.uint8)
        square[2:6, 2:6, 0] = 128
        result = self.render_pair(square, square)[3]
        np.testing.assert_allclose(result[3, :, 0], [2, 32, 178, 184, 184, 178, 32, 2], atol=1)
        np.testing.assert_array_equal(result[:, :, 1:], square[:, :, 1:])

    def test_incoming_alpha_uses_previous_composited_result(self):
        self.recipe["graph"] = [
            dict(id="trail", op="trail-over", inputs=["A", "B"], start=.5),
        ]
        self.build()
        empty = np.zeros((2, 3, 4), np.uint8)
        blue = np.full_like(empty, [0, 30, 50, 80])
        result = self.render_pair(empty, blue)
        np.testing.assert_array_equal(result[:, 0, 0, 3], [0, 80, 80, 173, 216, 237, 80])

    def test_bound_parameters(self):
        for op, fields in [
            ("stretch-shutter", dict(minSamples=1)),
            ("stretch-shutter", dict(maxSamples=65)),
            ("stretch-shutter", dict(minSamples=15, maxSamples=14)),
            ("stretch-shutter", dict(maxSamples=18.5)),
            ("stretch-shutter", dict(scaleX=0)),
            ("stretch-shutter", dict(scaleY=17)),
            ("fading-zoom", dict(decay=0)),
            ("fading-zoom", dict(amount=2)),
            ("halo-glow", dict(threshold=1)),
            ("halo-glow", dict(width=-1)),
            ("halo-glow", dict(exposure=-1)),
        ]:
            self.recipe["graph"] = [dict(id="invalid", op=op, **fields)]
            with self.subTest(op=op, fields=fields), self.assertRaises(ValueError):
                self.build()
