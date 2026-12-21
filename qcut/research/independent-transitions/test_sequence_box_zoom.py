"""Generated plates exercise the shutter, fixed portrait target and exact center cut."""

import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class BoxZoomTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe = dict(id="seq-unit", mode="box-zoom", frames=44,
                           resourceId="123", packageHash="a" * 32)
        self.folder = self.resource.parent / "seq" / "src1"
        self.folder.mkdir(parents=True, exist_ok=True)

    def plates(self, center=None):
        from PIL import Image

        for index in range(44):
            image = Image.new("RGBA", (18, 32))
            if index == 21 and center:
                image.paste(center, (0, 0, 18, 16))
            image.save(self.folder / f"src1_{index:05d}.png")
        self.build()

    def test_center_is_last_a_then_first_b(self):
        self.plates()
        frames = self.render("seq-unit", n=5, width=32, height=18)
        np.testing.assert_allclose(frames[1:4], [(184, 20, 0, 255),
                                                (211, 23, 0, 255),
                                                (0, 21, 206, 255)], atol=1)

    def test_plate_orientation_and_transparency(self):
        self.plates((255, 255, 255, 255))
        black = (0, 0, 0, 255)
        for w, h, bright, dark in [(18, 32, (5, 9), (26, 9)), (32, 18, (9, 5), (9, 26))]:
            with self.subTest(width=w):
                self.render("seq-unit", n=3, width=w, height=h, colors=(black, black))
                data = (self.root / "seq-unit.rgba").read_bytes()
                center = np.frombuffer(data, np.uint8).reshape(3, h, w, 4)[1]
                self.assertGreater(center[bright][0], 245)
                self.assertLess(center[dark][0], 5)
        clear = (0,) * 4
        self.assertEqual(self.render("seq-unit", n=3, width=1, height=1,
                                     colors=(clear, clear))[1], clear)

    def test_rejects_incomplete_timeline(self):
        self.recipe["frames"] = 43
        with self.assertRaisesRegex(ValueError, "broadcast timing"):
            self.build()


if __name__ == "__main__":
    unittest.main()
