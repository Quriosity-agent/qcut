"""Exercise the camera shutter without any private viewfinder plates."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires Pillow and NumPy")
class ViewfinderTests(MediaFixture):
    def create(self):
        from PIL import Image, ImageDraw

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="viewfinder", frames=1)
        folder = self.resource.parent / "image"
        folder.mkdir()
        for i in range(2):
            focus = Image.new("RGBA", (9, 9))
            focus.putpixel((4, 4), (200, 60 + i * 40, 0, 255))
            focus.save(folder / f"focus{i}.png")
        for i in range(4):
            mark = Image.new("RGBA", (13, 31))
            ImageDraw.Draw(mark).rectangle((2, 8, 10, 22), fill=(0, 0, 120 + i * 40, 255))
            mark.save(folder / f"line{i}.png")
        Image.new("RGBA", (8, 8), (0, 0, 0, 255)).save(folder / "shutter.png")
        return folder

    def test_partial_shutter_uses_imported_coverage(self):
        from PIL import Image
        folder = self.create()
        for path in folder.glob("*.png"):
            value = (0, 0, 240, 128) if path.stem == "shutter" else (0, 0, 0, 0)
            Image.new("RGBA", (8, 8), value).save(path)
        self.build()
        frames = self.render("seq-unit", n=9, width=24, height=12)
        self.assertEqual(frames[2], (90, 10, 60, 255))

    def test_seven_aspect_profiles(self):
        self.create()
        self.build()
        for w, h, dx, dy in ((181, 381, .02, .08), (181, 321, .12, .09), (241, 321, .12, .10),
                             (241, 241, .13, .13), (321, 241, .10, .12), (321, 181, .09, .12),
                             (381, 181, .08, .02)):
            with self.subTest(width=w, height=h):
                self.render("seq-unit", n=9, width=w, height=h)
                movie = np.fromfile(self.root / "seq-unit.rgba", np.uint8).reshape(9, h, w, 4)
                self.assertEqual(tuple(movie[4, 0, 0]), (0, 0, 0, 255))
                self.assertEqual(movie[4, h // 2, w // 2, 1], 100 if w == h else 180)
                short, long = (200, 255) if min(w, h) == 241 and w != h else (40, 120)
                side, top = (short, long) if w < h else (long, short)
                for u in (dx, 1 - dx):
                    self.assertEqual(movie[4, h // 2, int(w * u), 2], 40 if w == h else side)
                for v in (dy, 1 - dy):
                    self.assertEqual(movie[4, int(h * v), w // 2, 2], top)
                self.assertTrue(np.all(movie[4, :, :, 3] == 255))
                self.assertTrue(np.all(movie[4, :, :, 0][movie[4, :, :, 2] > 0] == 0))

    def test_defocus_blurs_both_axes_then_restores_detail(self):
        from PIL import Image

        for path in self.create().glob("*.png"):
            Image.new("RGBA", (8, 8)).save(path)
        self.build()
        y, x = np.indices((96, 128))
        pattern = np.full((96, 128, 4), 255, dtype=np.uint8)
        pattern[..., 0] = x % 2 * 255
        pattern[..., 1] = y % 2 * 255
        pattern[..., 2] = (x + y) % 2 * 255
        movie = self.render_frames(pattern, pattern, preset="seq-unit", n=19)
        np.testing.assert_array_equal(movie[5], pattern)
        for frame in (2, 12):
            with self.subTest(frame=frame):
                interior = movie[frame, 32:-32, 32:-32, :3]
                self.assertLess(np.ptp(interior, axis=(0, 1)).max(), 10)
                np.testing.assert_allclose(interior.mean(axis=(0, 1)), 127.5, atol=1)

    def test_zero_radius_and_opaque_shutter(self):
        folder = self.create()
        from PIL import Image
        for p in folder.glob("*.png"):
            if p.stem != "shutter":
                Image.new("RGBA", (8, 8)).save(p)
        self.build()
        frames = self.render("seq-unit", n=41, width=24, height=12)
        self.assertEqual(frames[1], (160, 18, 0, 255))
        self.assertEqual(frames[9:32], [(0, 0, 0, 255)] * 23)
        self.assertEqual(frames[39], (0, 18, 178, 255))
        self.assertEqual((frames[0], frames[-1]), (A, B))

    def test_missing_or_oversized_marks(self):
        from PIL import Image
        folder = self.create()
        (folder / "line3.png").unlink()
        with self.assertRaises(FileNotFoundError):
            self.build()
        Image.new("RGBA", (257, 8)).save(folder / "line3.png")
        self.build()
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
