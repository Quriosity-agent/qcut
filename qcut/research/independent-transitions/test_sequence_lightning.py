"""Generated bolt plates exercise the 69-frame clock independently of footage."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class LightningTests(MediaFixture):
    def plates(self, width=512):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="lightning", frames=69,
                           resourceId="123", packageHash="a" * 32)
        folder = self.resource.parent / "xshader/resource1/seq/lightning"
        folder.mkdir(parents=True)
        for i in range(69):
            Image.new("RGB", (width, 512), (0, 2 * i, 0)).save(folder / f"lightning{i:02}.png")
        self.build()

    def test_clock_and_crossfade(self):
        self.plates()
        frames = self.render("seq-unit", n=41, width=19, height=11)
        for i in range(1, 40):
            with self.subTest(frame=i):
                r, g, b, alpha = frames[i]
                self.assertEqual((g, alpha), (20 + 2 * (69 * i // 40), 255))
                if i <= 11:
                    self.assertEqual((r, b), (A[0], A[2]))
                if i >= 25:
                    self.assertEqual((r, b), (B[0], B[2]))
        self.assertLessEqual(abs(frames[20][0] - 80), 1)
        self.assertLessEqual(abs(frames[20][2] - 112), 1)

    def test_transparent_footage_still_produces_opaque_output(self):
        self.plates()
        frames = self.render("seq-unit", n=11, width=1, height=1, colors=((0,) * 4,) * 2)
        self.assertEqual(frames[1:-1], [(0, 0, 0, 255)] * 9)

    def test_wrong_plate_dimensions(self):
        self.plates(width=511)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
