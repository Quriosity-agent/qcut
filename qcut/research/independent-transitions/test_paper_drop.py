"""Generated paper, rim and matte regressions for the independent torn-paper cut."""

import subprocess
import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires Pillow and NumPy")
class PaperDropTests(MediaFixture):
    def create(self):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="paper-drop", frames=1)
        folder = self.resource.parent / "image"
        folder.mkdir()
        Image.new("RGBA", (8, 8), (255, 255, 255, 168)).save(folder / "paper.png")
        for axis in ("horz", "vert"):
            (folder / axis).mkdir()
            for name in ("left", "mid", "right"):
                rim = (12, 70, 100, 255) if axis == "vert" and name == "left" else (0, 0, 0, 0)
                Image.new("RGBA", (8, 8), rim).save(folder / axis / (name + ".png"))
                mask = 255 if name == "left" else 0
                Image.new("RGBA", (4, 4), (0, 0, 0, mask)).save(folder / axis / (name + "Mask.png"))
        return folder

    def test_aspect_selection_and_release(self):
        self.create()
        self.build()
        for w, h, color in ((32, 16, A), (16, 16, A), (16, 32, (12, 70, 100, 255))):
            with self.subTest(size=(w, h)):
                frames = self.render("seq-unit", n=21, width=w, height=h)
                self.assertEqual(frames[4], A)
                self.assertEqual(frames[5], color)
                self.assertEqual(frames[18], B)

    def test_middle_scrap_reveals_right_rim_before_right_scrap_falls(self):
        from PIL import Image

        folder = self.create() / "horz"
        Image.new("RGBA", (8, 8)).save(folder / "leftMask.png")
        gold, cyan = (210, 190, 35, 255), (35, 190, 210, 255)
        for name, start, stop, rim_end, color in (("mid", 16, 44, 23, gold),
                                                   ("right", 30, 58, 40, cyan)):
            mask = Image.new("RGBA", (64, 64))
            mask.paste((0, 0, 0, 255), (start, 0, stop, 64))
            mask.save(folder / f"{name}Mask.png")
            rim = Image.new("RGBA", (64, 64))
            rim.paste(color, (start, 0, rim_end, 64))
            rim.save(folder / f"{name}.png")
        self.build()
        movie = self.render_frames(np.full((64, 64, 4), A, dtype=np.uint8),
                                   np.full((64, 64, 4), B, dtype=np.uint8),
                                   preset="seq-unit", n=21)
        # At x=34 the middle matte initially hides the cyan rim underneath.
        np.testing.assert_array_equal(movie[[5, 7, 12], 14, 34], [A, cyan, B])
        np.testing.assert_array_equal(movie[[5, 7, 9], 46, 34], [A, A, cyan])
        np.testing.assert_array_equal(movie[7, [14, 46], 19], [B, gold])
        np.testing.assert_array_equal(movie[12, [14, 46], 48], [B, A])

    def test_freezes_last_drawn_frame(self):
        self.create()
        self.build()
        size = 16 * 16
        left, right, out = (self.root / name for name in ("a", "b", "out"))
        left.write_bytes(b"".join(bytes((i, 20, 50, 255)) * size for i in range(10)))
        right.write_bytes(bytes(B) * size * 11)
        subprocess.run([self.binary, "--preset", "seq-unit", "--input-a", left, "--input-b", right,
                        "--width", "16", "--height", "16", "--frames", "21", "--output", out],
                       env=self.env, check=True, timeout=10)
        movie = np.frombuffer(out.read_bytes(), np.uint8).reshape(21, 16, 16, 4)
        self.assertEqual(movie[3:8, 8, 8, 0].tolist(), [3, 4, 4, 4, 4])

    def test_short_window_has_no_capture(self):
        self.create()
        self.build()
        frames = self.render("seq-unit", n=5, width=16, height=16)
        self.assertEqual(frames[1], (0, 0, 0, 255))

    def test_incomplete_mattes_and_invalid_timing(self):
        folder = self.create()
        self.recipe["frames"] = 2
        with self.assertRaises(ValueError):
            self.build()
        self.recipe["frames"] = 1
        (folder / "vert" / "midMask.png").unlink()
        with self.assertRaises(FileNotFoundError):
            self.build()
        self.assertFalse((self.root / "seq-unit.qcae").exists())


if __name__ == "__main__":
    unittest.main()
