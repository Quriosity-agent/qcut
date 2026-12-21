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

    def test_incomplete_film(self):
        (self.resource.parent / "seq" / "film3" / "film3_1.png").unlink()
        with self.assertRaises(FileNotFoundError):
            self.build(replace=True)


if __name__ == "__main__":
    unittest.main()
