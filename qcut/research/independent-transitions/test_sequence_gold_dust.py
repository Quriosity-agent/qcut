"""Exercise moving gold masks and two exposure ranges with generated displacement plates."""

import unittest
from unittest.mock import patch

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class GoldDustTests(MediaFixture):
    def plate(self, value, width=400):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="gold-dust", frames=1,
                           resourceId="123", packageHash="a" * 32)
        folder = self.resource / "images"
        folder.mkdir(exist_ok=True)
        Image.new("RGB", (width, 400), (value,) * 3).save(folder / "bW.png")
        self.build(replace=True)

    def pixels(self, w=160, h=90):
        self.render("seq-unit", n=41, width=w, height=h)
        data = (self.root / "seq-unit.rgba").read_bytes()
        return np.frombuffer(data, dtype=np.uint8).reshape(41, h, w, 4)

    def test_wipe_and_warm_particles(self):
        self.plate(128)
        frames = self.pixels()
        self.assertTrue((frames[..., 3] == 255).all())
        for i, expected in [(4, (170, 18, 2)), (12, (190, 11, 12)), (20, (163, 11, 49)),
                            (24, (114, 11, 83)), (28, (54, 14, 127)), (33, (4, 18, 183))]:
            with self.subTest(frame=i):
                actual = frames[i, ..., :3].mean((0, 1))
                np.testing.assert_allclose(actual, expected, atol=3)

    def test_warp_and_noise_use_the_same_inverse_clock(self):
        self.plate(128)
        frames = self.pixels()
        # At the cut, the shortened composition falls in the lower easing bin.
        # Neighbouring frames distinguish that shift from a constant delay.
        sites = [(19, 50, 107), (20, 49, 151), (21, 53, 16)]
        red = [int(frames[i, y, x, 0]) for i, y, x in sites]
        np.testing.assert_allclose(red, [175, 159, 212], atol=2)

    def test_matte_edge_between_adjacent_rows(self):
        self.plate(128)
        self.render("seq-unit", n=59, width=48, height=48)
        frames = np.fromfile(self.root / "seq-unit.rgba", dtype=np.uint8).reshape(59, 48, 48, 4)
        # At 40/58 the top edge is just past the centre of row 12 in the expanded card.
        np.testing.assert_allclose(frames[40, ..., :3].mean((0, 1)), (100, 13, 97), atol=2)

    def test_luma_key_keeps_partial_coverage_at_the_cut(self):
        self.plate(128)
        blue = []
        for red in (139, 140, 141):
            left = (red, 205, 233, 255)
            self.render("seq-unit", n=5, width=48, height=36, colors=(left, (0, 20, 200, 255)))
            frames = np.fromfile(self.root / "seq-unit.rgba", dtype=np.uint8).reshape(5, 36, 48, 4)
            blue.append(frames[2, ..., 2].mean())
        # The middle swatch straddles the narrow transition of the bright pass.
        np.testing.assert_allclose(blue, (167, 202, 232), atol=3)

    def test_plate_displaces_wipe(self):
        self.plate(0)
        dark = self.pixels()
        self.plate(255)
        bright = self.pixels()
        self.assertGreater(bright[24, ..., 0].mean() - dark[24, ..., 0].mean(), 80)
        self.assertLess(bright[24, ..., 2].mean() - dark[24, ..., 2].mean(), -35)

    def test_transparent_plate_has_no_overlay_weight(self):
        from PIL import Image

        self.plate(0)
        dark = self.pixels(96, 54)
        Image.new("RGBA", (400, 400), (0, 0, 0, 0)).save(self.resource / "images" / "bW.png")
        self.build(replace=True)
        transparent = self.pixels(96, 54)
        self.plate(128)
        neutral = self.pixels(96, 54)
        red = transparent[24, ..., 0].mean()
        self.assertGreater(red - dark[24, ..., 0].mean(), 40)
        self.assertAlmostEqual(red, neutral[24, ..., 0].mean(), delta=2)

    def test_transparency_and_tiny_canvases(self):
        self.plate(128)
        clear = (0,) * 4
        with patch("test_ae_media.A", clear), patch("test_ae_media.B", clear):
            self.assertFalse(self.pixels(1, 1).any())
            self.assertFalse(self.pixels(7, 13).any())
        with patch("test_ae_media.A", (220, 210, 200, 255)):
            first = self.pixels(54, 96)
            self.assertTrue((first[12, ..., 0] == 255).any())
            np.testing.assert_array_equal(first, self.pixels(54, 96))

    def test_translucent_particles_retain_emissive_color(self):
        self.plate(128)
        violet = (64, 0, 128, 128)
        self.render("seq-unit", n=29, width=64, height=36, colors=(violet, violet))
        pixels = np.fromfile(self.root / "seq-unit.rgba", dtype=np.uint8).reshape(29, -1, 4)
        particles = pixels[1:-1]
        self.assertTrue((particles[..., 2] > particles[..., 3]).any())

    def test_invalid_displacement_plate(self):
        self.plate(128, width=399)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
