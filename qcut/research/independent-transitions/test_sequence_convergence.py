"""Convergence uses all four motion fields on the same 60-frame clock."""

import unittest
from unittest.mock import patch

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ConvergenceTests(MediaFixture):
    def plates(self, count=60):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="convergence", frames=60,
                           resourceId="123", packageHash="a" * 32)
        root = self.resource.parent
        for key in ("seq/in", "mp4", "image"):
            (root / key).mkdir(parents=True)
        for i in range(60):
            Image.new("RGB", (720, 720), (i, 0, 0)).save(root / f"seq/in/in_{i:02}.png")
        for key, side in (("filter", 512), ("mask", 500), ("dark", 1080)):
            Image.new("RGB", (side, side)).save(root / f"image/{key}.png")
        for key in ("Dark", "Middle", "Light", "Highlight"):
            (root / f"mp4/offset{key}.mp4").touch()

        def flow(path, packed):
            self.assertFalse(packed)
            length = count if path.stem == "offsetHighlight" else 60
            yield from [np.full((500, 500, 4), 128, np.uint8)] * length

        with patch("ae_video.decode_video", side_effect=flow) as decoder:
            self.build()
            self.assertEqual(decoder.call_count, 4)

    def test_spark_clock_and_endpoints(self):
        self.plates()
        black = (0, 0, 0, 255)
        frames = self.render("seq-unit", n=121, width=11, height=7, colors=(black, black))
        for index in (1, 19, 60, 119):
            level = index // 2
            # Both input layers apply the same spark before the screen blend.
            red = round(level * (2 - level / 255))
            self.assertEqual(frames[index], (red, 0, 0, 255))
        self.assertEqual(self.render("seq-unit", n=5, width=7, height=11,
                                     colors=(black, black))[2], frames[60])

    def test_truncated_motion_field(self):
        with self.assertRaisesRegex(ValueError, "Incomplete convergence plate"):
            self.plates(count=59)


if __name__ == "__main__":
    unittest.main()
