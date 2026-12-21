"""Synthetic light plates isolate the overlapping 53/54 frame clocks."""

import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class SpringFlareTests(MediaFixture):
    def plates(self, side=450, palette=564):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="spring-flare", frames=53,
                           resourceId="123", packageHash="a" * 32)
        for key, count, size in (("a", 53, 500), ("b", 54, side)):
            folder = self.resource.parent / "seq" / key
            folder.mkdir(parents=True)
            for i in range(count):
                color = (i, 0, 0) if key == "a" else (0, i, 0)
                Image.new("RGB", (size, size), color).save(folder / f"{key}_{i}.png")
        target = self.resource.parent / "image"
        target.mkdir()
        Image.new("RGB", (palette, palette), (255, 0, 0)).save(target / "coldCol.png")
        self.build()

    def test_clocks_and_dissolve(self):
        self.plates()
        frames = self.render("seq-unit", n=109, width=9, height=11,
                             colors=((0, 0, 20, 255), (0, 0, 120, 255)))
        self.assertEqual(frames[2], (1, 1, 20, 255))
        self.assertEqual(frames[54], (27, 27, 70, 255))
        self.assertEqual(frames[107], (52, 53, 120, 255))

    def test_palette_dimensions(self):
        self.plates(palette=563)
        self.probe_failure("seq-unit")

    def test_old_pack_without_palette(self):
        from unittest.mock import patch
        import import_broadcast

        layout = import_broadcast._LAYOUTS["spring-flare"]
        with patch.dict(import_broadcast._LAYOUTS, {"spring-flare": layout[:2]}):
            self.plates()
        self.assertEqual(self.render("seq-unit")[4][2:], (100, 255))

    def test_second_plate_dimensions(self):
        self.plates(side=500)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
