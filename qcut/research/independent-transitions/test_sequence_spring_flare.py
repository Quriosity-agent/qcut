"""Synthetic light plates isolate the overlapping 53/54 frame clocks."""

import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class SpringFlareTests(MediaFixture):
    def plates(self, side=450):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="spring-flare", frames=53,
                           resourceId="123", packageHash="a" * 32)
        for key, count, size in (("a", 53, 500), ("b", 54, side)):
            folder = self.resource.parent / "seq" / key
            folder.mkdir(parents=True)
            for i in range(count):
                color = (i, 0, 0) if key == "a" else (0, i, 0)
                Image.new("RGB", (size, size), color).save(folder / f"{key}_{i}.png")
        self.build()

    def test_clocks_and_dissolve(self):
        self.plates()
        frames = self.render("seq-unit", n=109, width=9, height=11,
                             colors=((0, 0, 20, 255), (0, 0, 120, 255)))
        self.assertEqual(frames[2], (1, 1, 20, 255))
        self.assertEqual(frames[54], (27, 27, 70, 255))
        self.assertEqual(frames[107], (52, 53, 120, 255))

    def test_second_plate_dimensions(self):
        self.plates(side=500)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
