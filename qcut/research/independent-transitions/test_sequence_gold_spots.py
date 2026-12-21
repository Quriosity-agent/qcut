"""Synthetic golden highlight and color cube regressions."""

import subprocess
import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class GoldSpotsTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe = dict(id="seq-unit", mode="gold-spots", frames=1,
                           resourceId="123", packageHash="a" * 32)
        self.folder = self.resource.parent / "image"
        self.folder.mkdir(exist_ok=True)

    def plates(self, palette=(255, 220, 145), size=512, encoding="JPEG"):
        from PIL import Image

        Image.new("RGB", (size, size), (80, 44, 164)).save(self.folder / "filter_bg.png")
        Image.new("RGB", (16, 16), palette).save(self.folder / "warmColor.png", format=encoding)
        self.build(replace=True)

    def test_color_cube_timing(self):
        self.plates()
        frames = self.render("seq-unit", n=9, width=7, height=13)
        np.testing.assert_allclose(frames[1:8], [(130, 32, 82, 255)] +
                                   [(80, 44, 164, 255)] * 5 + [(40, 32, 182, 255)], atol=1)
        clear = (0,) * 4
        self.assertEqual(self.render("seq-unit", n=3, width=1, height=1,
                                     colors=(clear, clear))[1], clear)

    def test_highlight_uses_warm_palette(self):
        w, h = 160, 90
        image = np.zeros((h, w, 4), np.uint8)
        image[..., 3] = 255
        for row in range(6, h, 14):
            for col in range(5, w, 14):
                image[row:row + 4, col:col + 4, :3] = 255
        left, right = self.root / "left", self.root / "right"
        left.write_bytes(image.tobytes())
        right.write_bytes(image.tobytes() * 2)

        def frame(name):
            out = self.root / name
            subprocess.run([
                self.binary, "--preset", "seq-unit", "--frames", "3",
                "--width", str(w), "--height", str(h),
                "--input-a", left, "--input-b", right, "--output", out,
            ], check=True, env=self.env, timeout=10)
            return np.frombuffer(out.read_bytes(), np.uint8).reshape(3, h, w, 4)[1]

        self.plates()
        warm = frame("warm")
        self.plates(palette=(0, 0, 0))
        dark = frame("dark")
        self.assertGreater(int(warm[..., 0].max()), int(dark[..., 0].max()) + 25)
        self.assertTrue((warm[..., 3] == 255).all())

    def test_invalid_palette_and_cube(self):
        with self.assertRaisesRegex(ValueError, "Invalid frame"):
            self.plates(encoding="PNG")
        self.plates(size=64)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
