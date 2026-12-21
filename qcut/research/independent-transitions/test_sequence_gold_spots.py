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

    def plates(self, palette=(255, 220, 145), size=512, encoding="JPEG", lower_color=None):
        from PIL import Image

        Image.new("RGB", (size, size), (80, 44, 164)).save(self.folder / "filter_bg.png")
        texture = Image.new("RGB", (16, 16), palette)
        if lower_color:
            texture.paste(lower_color, (0, 8, 16, 16))
        texture.save(self.folder / "warmColor.png", format=encoding)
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
        warm, dark = self.highlight_pair(image, palette=(255, 0, 0), lower_color=(0, 0, 255))
        center = (warm.astype(int) - dark)[h // 3:2 * h // 3]
        self.assertGreater(int(center[..., 0].max()), 25)
        self.assertEqual(int(center[..., 2].max()), 0)
        self.assertGreater(int(warm[..., 0].max()), int(dark[..., 0].max()) + 25)
        self.assertTrue((warm[..., 3] == 255).all())

    def test_glints_at_odd_sized_edges(self):
        image = np.zeros((97, 315, 4), np.uint8)
        image[..., 3] = 255
        for y in (0, 93):
            for x in range(0, 315, 14):
                image[y:y + 4, x:x + 4, :3] = 255
        for x in (0, 311):
            for y in range(0, 97, 14):
                image[y:y + 4, x:x + 4, :3] = 255
        warm, dark = self.highlight_pair(image)
        difference = warm[..., 0].astype(int) - dark[..., 0]
        edges = [difference[:5], difference[-5:], difference[:, :5], difference[:, -5:]]
        for edge in edges:
            self.assertGreater(int(edge.max()), 10)
        self.assertEqual(int(difference[48, 157]), 0)

    def highlight_pair(self, image, **palette):
        h, w = image.shape[:2]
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

        self.plates(**palette)
        warm = frame("warm")
        self.plates(palette=(0, 0, 0))
        dark = frame("dark")
        return warm, dark

    def test_invalid_palette_and_cube(self):
        with self.assertRaisesRegex(ValueError, "Invalid frame"):
            self.plates(encoding="PNG")
        self.plates(size=64)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
