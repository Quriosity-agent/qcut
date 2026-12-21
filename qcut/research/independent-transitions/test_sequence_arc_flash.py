"""Arc flash test plates isolate source selection, screening and cube intensity."""

import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ArcFlashTests(MediaFixture):
    def plates(self, size=512):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="arc-flash", frames=41,
                           resourceId="123", packageHash="a" * 32)
        folder = self.resource.parent / "seq/guangxiao"
        folder.mkdir(parents=True)
        for i in range(41):
            Image.new("RGB", (600, 600), (0, 3 * i, 0)).save(folder / f"guangxiao_{i+37:04}.png")
        image = self.resource.parent / "image"
        image.mkdir()
        Image.new("RGB", (size, size), (0, 20, 0)).save(image / "filter1.png")
        self.build()

    def test_clock_cut_and_grade(self):
        self.plates()
        frames = self.render("seq-unit", n=41, width=17, height=9)
        self.assertEqual(frames[1], (180, 23, 0, 255))
        self.assertEqual(frames[13], (90, 56, 0, 255))
        self.assertEqual(frames[14], (0, 59, 100, 255))
        self.assertEqual(frames[39], (0, 128, 200, 255))

    def test_malformed_cube(self):
        self.plates(size=256)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
