"""Depth-less scan and destination alpha, with generated black cube and neutral motion."""

import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class CyanSweepTests(MediaFixture):
    def plates(self, side=512):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="cyan-sweep", frames=30,
                           resourceId="123", packageHash="a" * 32)
        folder = self.resource.parent / "seq/a"
        folder.mkdir(parents=True)
        for i in range(30):
            Image.new("RGB", (500, 500), (128,) * 3).save(folder / f"{i:02}.png")
        image = self.resource.parent / "image"
        image.mkdir()
        Image.new("RGB", (side, side)).save(image / "filter_1.png")
        self.build()

    def test_waveform(self):
        self.plates()
        frames = self.render("seq-unit", n=41, width=9, height=13)
        self.assertEqual(frames[28], (0, 0, 0, 255))
        self.assertEqual(frames[31], (18, 21, 61, 255))
        self.assertEqual(frames[34], (123, 255, 255, 255))
        self.assertEqual(frames[37], (8, 12, 61, 255))
        self.assertEqual(frames[39], (0, 0, 0, 255))

    def test_destination_alpha(self):
        self.plates()
        frames = self.render("seq-unit", n=41, width=1, height=1,
                             colors=((0,) * 4, (0, 0, 0, 64)))
        self.assertEqual([pixel[3] for pixel in frames[1:-1]], [112] * 39)

    def test_bad_filter(self):
        self.plates(side=511)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
