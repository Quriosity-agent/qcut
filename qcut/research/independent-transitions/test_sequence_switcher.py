"""Synthetic coverage for the portrait card composition and its rotated viewport."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires Pillow and NumPy")
class SequenceSwitcherTests(MediaFixture):
    def create(self, show_cards):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="app-switch", frames=1)
        folder = self.resource.parent / "image"
        folder.mkdir()
        for name in ("background", "maskA", "topA", "botA", "midA", "mskA", "maskB", "topB", "botB"):
            alpha = 255 if name == "background" or show_cards and name.startswith("mask") else 0
            Image.new("RGBA", (4, 8), (35, 72, 99, alpha)).save(folder / (name + ".png"))

    def test_transparent_cards_reveal_background(self):
        self.create(False)
        self.build()
        for w, h in ((36, 64), (64, 36), (36, 36)):
            with self.subTest(w=w, h=h):
                frames = self.render("seq-unit", n=5, width=w, height=h)
                self.assertEqual(frames, [A, *[(35, 72, 99, 255)] * 3, B])

    def test_card_path_and_layer_order(self):
        self.create(True)
        self.build()
        frames = self.render("seq-unit", n=55, width=36, height=64)
        w, h = 36, 64
        output = (self.root / "seq-unit.rgba").read_bytes()
        self.assertEqual(len(frames), 55)
        image = np.frombuffer(output, dtype=np.uint8).reshape(55, h, w, 4)
        self.assertEqual(tuple(image[1, 32, 18]), A)
        self.assertEqual(tuple(image[37, 32, 26]), A)
        self.assertEqual(tuple(image[37, 32, 9]), B)
        self.assertEqual(tuple(image[37, 0, 18]), (35, 72, 99, 255))
        self.assertEqual(tuple(image[53, 32, 18]), B)

    def test_rejects_bad_timing_and_incomplete_pack(self):
        self.create(True)
        self.recipe["frames"] = 2
        with self.assertRaisesRegex(ValueError, "Invalid app switch timing"):
            self.build()
        self.recipe["frames"] = 1
        (self.resource.parent / "image" / "topB.png").unlink()
        with self.assertRaises(FileNotFoundError):
            self.build()
        self.assertFalse((self.root / "seq-unit.qcae").exists())


if __name__ == "__main__":
    unittest.main()
