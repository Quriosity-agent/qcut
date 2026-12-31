"""Frame-coded sources verify independent shutter times without authored assets."""

import subprocess
import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class FreezePanelsTests(MediaFixture):
    def setUp(self):
        super().setUp()
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="freeze-panels", frames=1,
                           resourceId="123", packageHash="a" * 32)
        blank = Image.new("RGBA", (8, 8))
        images = self.resource.parent / "image"
        images.mkdir(exist_ok=True)
        for name in ("dark", "shadow1", "shadow2", "shadow3"):
            blank.save(images / f"{name}.png")
        for index, lengths in enumerate(((6,) * 5, (1, 4, 4, 1), (4, 3, 9)), start=1):
            for suffix, count in zip(("", "a", "b", "c", "d"), lengths):
                name = f"film{index}{suffix}"
                directory = self.resource.parent / "seq" / name
                directory.mkdir(parents=True, exist_ok=True)
                for frame in range(count):
                    blank.save(directory / f"{name}_{frame}.png")
        self.build()

    def coded_frames(self, count, w=160, h=90):
        n = count // 2
        a, b, out = (self.root / key for key in ("left", "right", "frames"))
        a.write_bytes(b"".join(bytes((i * 10 + 5, 0, 0, 255)) * w * h for i in range(n)))
        b.write_bytes(bytes((0, 0, 230, 255)) * w * h * (count - n))
        subprocess.run([
            self.binary, "--preset", "seq-unit", "--frames", str(count),
            "--width", str(w), "--height", str(h), "--input-a", a,
            "--input-b", b, "--output", out,
        ], check=True, env=self.env, timeout=10)
        return np.frombuffer(out.read_bytes(), np.uint8).reshape(count, h, w, 4)

    def test_photographs_freeze_at_separate_cues(self):
        frames = self.coded_frames(41)
        for index in (24, 27):
            for y, x, value in ((70, 25, 15), (18, 125, 115), (24, 22, 175)):
                np.testing.assert_allclose(frames[index, y, x], (value, 0, 0, 255), atol=1)
        self.assertEqual(tuple(frames[-1, 24, 22]), (0, 0, 230, 255))

    def test_no_preceding_draw_leaves_first_panel_empty(self):
        frames = self.coded_frames(21, w=90, h=160)
        np.testing.assert_allclose(frames[9, 80, 65], (0, 0, 230, 255), atol=1)
        np.testing.assert_allclose(frames[9, 80, 20], (55, 0, 0, 255), atol=1)

    def test_rotated_film_leading_edge(self):
        from PIL import Image

        film = self.resource.parent / "seq" / "film1"
        first = Image.new("RGBA", (8, 8), (0, 255, 0, 255))
        for path in film.glob("*.png"):
            first.save(path)
        self.build(replace=True)
        frame = self.coded_frames(19, w=256, h=144)[1]
        # The rotated first row crosses the outer edge before the next tile.
        np.testing.assert_allclose(frame[63, [13, 21], 1], (70, 136), atol=1)
        np.testing.assert_allclose(frame[62, [56, 60], 1], (78, 0), atol=1)

    def test_shadow_follows_source_image_orientation(self):
        from PIL import Image

        shadow = Image.new("RGBA", (8, 8))
        shadow.paste((0, 0, 0, 255), (0, 0, 8, 4))
        shadow.save(self.resource.parent / "image" / "shadow1.png")
        self.build(replace=True)
        frame = self.coded_frames(19, w=256, h=144)[3]
        self.assertEqual(tuple(frame[58, [45, 195], 0]), (35, 11))

    def test_single_motion_blur_pass(self):
        from PIL import Image

        strip = Image.new("RGBA", (256, 256), (0, 0, 0, 255))
        strip.paste((0, 255, 0, 255), (0, 0, 128, 256))
        for path in (self.resource.parent / "seq" / "film3").glob("*.png"):
            strip.save(path)
        self.build(replace=True)
        frame = self.coded_frames(19, w=256, h=144)[8]
        np.testing.assert_allclose(frame[15:20, 12, 1], (250, 221, 158, 81, 25), atol=1)
        np.testing.assert_allclose(frame[14:19, 56, 1], (210, 134, 57, 13, 1), atol=1)

    def test_incomplete_film(self):
        (self.resource.parent / "seq" / "film3" / "film3_1.png").unlink()
        with self.assertRaises(FileNotFoundError):
            self.build(replace=True)


if __name__ == "__main__":
    unittest.main()
