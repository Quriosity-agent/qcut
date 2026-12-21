"""Star aperture and local strip timing tests with generated frames."""

import subprocess
import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires Pillow and NumPy")
class SequenceStarTests(MediaFixture):
    def create(self, active=None):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="star-blur", frames=79)
        folder = self.resource.parent / "seq" / "xy"
        folder.mkdir(parents=True)
        for index in range(79):
            green = 32 if active == index else 0
            Image.new("RGB", (3, 4), (0, green, 0)).save(folder / f"xy_{index}.png")

    def test_strip_starts_ten_frames_in_and_spans_36_ticks(self):
        self.create(active=28)
        self.build()
        for w, h in ((1, 1), (8, 14), (14, 8)):
            with self.subTest(w=w, h=h):
                frames = self.render("seq-unit", n=9, width=w, height=h)
                self.assertEqual(frames[2], A)
                self.assertEqual(frames[4], (90, 103, 100, 255))
                self.assertEqual(frames[6], B)
                self.assertEqual([i for i, c in enumerate(frames) if c[1] > 20], [4])

    def test_highlight_spreads_while_constant_channels_hold(self):
        self.create()
        self.build()
        left, right, out = (self.root / name for name in ("a", "b", "result"))
        frame = np.zeros((90, 90, 4), dtype=np.uint8)
        frame[:, :, 1] = 16
        frame[:, :, 3] = 255
        frame[43:47, 43:47, 0] = 255
        left.write_bytes(frame.tobytes() * 2)
        right.write_bytes(frame.tobytes() * 3)
        subprocess.run([
            self.binary, "--preset", "seq-unit", "--frames", "5", "--width", "90",
            "--height", "90", "--input-a", left, "--input-b", right, "--output", out,
        ], check=True, env=self.env, timeout=20)
        middle = np.frombuffer(out.read_bytes(), dtype=np.uint8).reshape(5, 90, 90, 4)[2]
        self.assertTrue(np.all(middle[:, :, 1:] == (16, 0, 255)))
        self.assertGreater(middle[40, 45, 0], 30)
        self.assertGreater(middle[45, 45, 0], 210)
        self.assertEqual(middle[0, 0, 0], 0)

    def test_invalid_strip_or_timing_rejected(self):
        self.create()
        self.recipe["frames"] = 78
        with self.assertRaisesRegex(ValueError, "Invalid sprite timing"):
            self.build()
        self.recipe["frames"] = 79
        (self.resource.parent / "seq" / "xy" / "xy_44.png").unlink()
        with self.assertRaisesRegex(ValueError, "Missing or unexpected"):
            self.build()


if __name__ == "__main__":
    unittest.main()
