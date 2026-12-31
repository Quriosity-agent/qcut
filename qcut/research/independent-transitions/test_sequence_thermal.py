"""Verify thermal palette timing without shipping vendor artwork or an ETC decoder."""

import struct
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ThermalTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="thermal", frames=1)

    def build_plates(self, palette_width=2000, scale=(0, 0, 0, 0), strip=(0, 0, 0, 0)):
        def decode(path, w, h):
            if path.name == "color.pkm":
                lut = np.zeros((1, palette_width, 4), np.uint8)
                lut[:, :, 1] = np.arange(palette_width) * 255 // palette_width
                lut[:, :, 3] = 255
                return lut
            if path.name == "colorsucai.pkm":
                return np.full((h, w, 4), scale, np.uint8)
            return np.full((h, w, 4), strip, np.uint8)

        folder = self.resource.parent / "image"
        for stem in ("color", "colorsucai", *[f"back/{r}/{r}{side}" for r in
                    ("1-1", "3-4", "4-3", "9-16", "16-9") for side in "AB"]):
            path = folder / (stem + ".pkm")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.touch()
        with patch("import_thermal.decode_plate", decode):
            self.build()

    def test_luma_selection_and_palette_ramps(self):
        self.build_plates()
        frames = self.render("seq-unit", n=41, width=17, height=9)
        self.assertEqual(frames[22], A)
        self.assertGreater(frames[25][0], 0)
        np.testing.assert_allclose(frames[28], (0, 65, 0, 255), atol=1)
        np.testing.assert_allclose(frames[32], (0, 34, 0, 255), atol=1)
        self.assertTrue(0 < frames[38][2] < B[2])
        self.assertEqual(frames[39][3], 255)

    def test_scale_fade_uses_interpolation_on_all_rgba_channels(self):
        self.build_plates(scale=(255, 0, 0, 255))
        black = (0, 0, 0, 255)
        self.render("seq-unit", n=5, width=110, height=99, colors=(black, black))
        pixels = np.fromfile(self.root / "seq-unit.rgba", np.uint8).reshape(5, 99, 110, 4)
        np.testing.assert_array_equal(pixels[1, 49, 104], (255, 0, 0, 255))
        np.testing.assert_array_equal(pixels[2, 49, 104], (64, 0, 0, 191))
        np.testing.assert_array_equal(pixels[2, 49, 80], black)

    def test_strip_edge_uses_the_fused_inverse_scale(self):
        red, black = (255, 0, 0, 255), (0, 0, 0, 255)
        self.build_plates(strip=red)
        image = np.full((320, 180, 4), black, np.uint8)
        frames = self.render_frames(image, image, preset="seq-unit", n=5)
        # At 2.5% the inverse UV rounds just below zero, outside the plate.
        np.testing.assert_array_equal(frames[1, 313, 4], black)
        np.testing.assert_array_equal(frames[1, 313, 5], red)
        np.testing.assert_array_equal(frames[1, 313, 175], red)
        np.testing.assert_array_equal(frames[1, 313, 176], black)

    def test_narrow_and_transparent(self):
        self.build_plates()
        frames = self.render("seq-unit", n=11, width=1, height=7, colors=((32, 0, 0, 128), B))
        self.assertEqual(frames[1], (32, 10, 100, 255))
        self.assertEqual(frames[8][3], 255)

    def test_invalid_palette_and_timing(self):
        self.build_plates(1999)
        self.probe_failure("seq-unit")
        self.recipe["frames"] = 2
        with self.assertRaisesRegex(ValueError, "thermal timing"):
            self.build(replace=True)

    def test_pkm_padding_channels_and_payload(self):
        from import_thermal import decode_plate
        path = self.root / "scale.pkm"
        header = struct.pack(">6s5H", b"PKM 20", 3, 4, 4, 3, 1)
        path.write_bytes(header + bytes(16))
        decoder = SimpleNamespace(decode_etc2a8=lambda data, w, h: bytes([8, 4, 32, 128]) * w * h)
        with patch.dict(sys.modules, {"texture2ddecoder": decoder}):
            pixels = decode_plate(path, 3, 1)
        self.assertEqual(pixels.shape, (1, 3, 4))
        self.assertEqual(tuple(pixels[0, 0]), (16, 2, 4, 128))
        with self.assertRaises(ValueError):
            decode_plate(path, 4, 1)
        path.write_bytes(header + bytes(15))
        with self.assertRaises(ValueError):
            decode_plate(path, 3, 1)
