"""The light and chromatic passes share a 30 Hz flash mask."""

import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class PulseWhiteTests(MediaFixture):
    def plates(self, side=512):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="pulse-white", frames=31,
                           resourceId="123", packageHash="a" * 32)
        folder = self.resource.parent / "seq/mask_2"
        folder.mkdir(parents=True)
        for i in range(31):
            value = (255,) * 4 if i == 1 else (0,) * 4
            Image.new("RGBA", (side, side), value).save(folder / f"mask_{i:03}.png")
        self.build()

    def test_plate_hold_and_late_cut(self):
        self.plates()
        a, b = (60, 60, 60, 255), (10, 10, 10, 255)
        frames = self.render("seq-unit", n=61, width=9, height=17, colors=(a, b))
        self.assertEqual(frames[1], a)
        self.assertEqual(frames[3], (184, 184, 184, 255))
        self.assertEqual(frames[4], a)
        self.assertEqual(frames[35], a)
        self.assertEqual(frames[36], b)

    def test_malformed_plates(self):
        self.plates(side=256)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
