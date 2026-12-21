"""Exercise the five no-face camera layouts and the 40-frame shutter clock."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class CameraFlashTests(MediaFixture):
    def plates(self, icon=45):
        from PIL import Image
        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="camera-flash", frames=1)
        folder = self.resource.parent / "image"
        folder.mkdir()
        Image.new("RGBA", (icon, 45)).save(folder / "landscape.png")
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

    def test_reject_wrong_icon(self):
        self.plates(icon=44)
        self.probe_failure("seq-unit")
