"""Exercise the five no-face camera layouts and the 40-frame shutter clock."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class CameraFlashTests(MediaFixture):
    def plates(self, icon=45, color=(0, 0, 0, 0)):
        from PIL import Image
        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="camera-flash", frames=1)
        folder = self.resource.parent / "image"
        folder.mkdir()
        Image.new("RGBA", (icon, 45), color).save(folder / "landscape.png")
        for ratio, size in zip(("9-16", "3-4", "1-1", "4-3", "16-9"),
                               ((720, 1280), (720, 960), (720, 720), (960, 720), (1280, 720))):
            Image.new("RGBA", size).save(folder / (ratio + ".png"))
        focus = self.resource.parent / "seq/Untitled"
        focus.mkdir(parents=True)
        blank = Image.new("RGBA", (720, 720))
        for i in range(40):
            frame = Image.new("RGBA", blank.size, (0, 255, 0, 255)) if i == 18 else blank
            frame.save(focus / f"{i + 20:03}.png")
        self.build()

    def test_flash_switch_and_layout(self):
        self.plates()
        for w, h in [(9, 16), (3, 4), (1, 1), (4, 3), (16, 9)]:
            with self.subTest(width=w, height=h):
                frames = self.render("seq-unit", n=41, width=w, height=h)
                self.assertEqual(frames[10], A)
                self.assertEqual(frames[18], (0, 255, 0, 255) if w - 1 <= h else A)
                self.assertEqual(frames[27], (255, 255, 255, 255))
                self.assertEqual(frames[35], B)

    def test_indicator_edges_at_half_pixel_anchors(self):
        ink = (0, 255, 19, 255)
        self.plates(color=ink)
        for w, h, x0, x1, y0, y1 in [(640, 360, 559, 580, 290, 312),
                                       (360, 640, 296, 318, 559, 581),
                                       (360, 360, 295, 317, 291, 312)]:
            with self.subTest(size=(w, h)):
                self.render("seq-unit", n=3, width=w, height=h)
                middle = np.memmap(self.root / "seq-unit.rgba", np.uint8, "r",
                                   shape=(3, h, w, 4))[1]
                mask = np.zeros((h, w), bool)
                mask[y0:y1 + 1, x0:x1 + 1] = True
                np.testing.assert_array_equal(np.all(middle == ink, axis=-1), mask)

    def test_reject_wrong_icon(self):
        self.plates(icon=44)
        self.probe_failure("seq-unit")
