"""Heart aperture, LUT and local-only pack validation."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires Pillow and NumPy")
class SequenceHeartTests(MediaFixture):
    def create(self, cube=512):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="heart-blur", frames=44)
        root = self.resource.parent
        strip = root / "seq" / "src1"
        strip.mkdir(parents=True)
        for i in range(44):
            Image.new("RGBA", (4, 6), (0, 0, 0, 255)).save(strip / f"{i}.png")
        (root / "image").mkdir()
        Image.new("RGB", (cube, cube), (30, 80, 120)).save(root / "image" / "filter.png")

    def test_color_cube_mixes_at_half_strength_at_the_seam(self):
        self.create()
        self.build()
        for w, h in ((1, 1), (9, 16), (16, 9), (16, 16)):
            with self.subTest(w=w, h=h):
                frames = self.render("seq-unit", n=21, width=w, height=h)
                self.assertEqual(frames[0], A)
                self.assertEqual(frames[-1], B)
                self.assertEqual(frames[10], (60, 50, 110, 255))
                self.assertEqual(frames[2], (165, 26, 12, 255))

    def test_invalid_color_cube_is_not_installed(self):
        self.create(cube=256)
        with self.assertRaisesRegex(ValueError, "color cube"):
            self.build()
        self.assertFalse((self.root / "seq-unit.qcae").exists())


if __name__ == "__main__":
    unittest.main()
