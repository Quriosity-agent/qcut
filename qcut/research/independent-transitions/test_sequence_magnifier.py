"""Generated glass and reflection masks for the magnifier."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class MagnifierTests(MediaFixture):
    def plates(self, active, rim_size=720):
        from PIL import Image
        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="magnifier", frames=1)
        folder = self.resource.parent / "image"
        folder.mkdir()
        for name in ("10_12", "9", "7", "Mask_00000", "4", "2"):
            size = rim_size if name == "Mask_00000" else 720
            color = (0, 0, 0, 255 if name in active else 0)
            Image.new("RGBA", (size, size), color).save(folder / f"{name}.png")
        self.build()

    def test_transparent_masks_keep_outgoing_frame_until_endpoint(self):
        self.plates(set())
        for w, h in ((16, 9), (9, 16), (13, 3)):
            self.assertEqual(self.render("seq-unit", width=w, height=h), [A] * 8 + [B])

    def test_opaque_lens_shows_incoming_and_rim_reflects_outgoing(self):
        self.plates({"10_12", "7"})
        for w, h in ((16, 9), (9, 16)):
            frames = self.render("seq-unit", width=w, height=h)
            self.assertEqual(frames[6], (27, 20, 170, 255))

    def test_reject_wrong_rim_size(self):
        self.plates(set(), rim_size=719)
        self.probe_failure("seq-unit")
