"""Generated ramps exercise the mirror fold, radial center and early cut."""

import subprocess
import unittest

from test_ae_media import A, B, MediaFixture, np


class CornerSwingTests(MediaFixture):
    def test_early_source_switch_preserves_solids(self):
        for count in (9, 30, 41):
            with self.subTest(frames=count):
                expected = [A if j / (count - 1) < 12.5 / 29 else B for j in range(count)]
                self.assertEqual(self.render("corner-swing", n=count), expected)

    @unittest.skipIf(np is None, "Requires NumPy")
    def test_pivot_and_mirrored_shutter_on_coordinate_ramps(self):
        data = np.full((41, 180, 320, 4), 255, dtype=np.uint8)
        data[:, :, :, 0] = np.linspace(0, 255, 320)
        data[:, :, :, 1] = np.linspace(0, 255, 180)[:, None]
        data[:20, :, :, 2] = 0
        a, b, out = (self.root / name for name in ("left", "right", "result"))
        data[:20].tofile(a)
        data[20:].tofile(b)
        subprocess.run([
            self.binary, "--preset", "corner-swing", "--frames", "41",
            "--width", "320", "--height", "180", "--input-a", a,
            "--input-b", b, "--output", out,
        ], env=self.env, check=True, timeout=25)
        frames = np.fromfile(out, np.uint8).reshape(data.shape)
        np.testing.assert_array_equal(frames[[0, 40]], data[[0, 40]])
        self.assertTrue((frames[..., 3] == 255).all())
        for j, expected in [
            (9, [[68, 12], [161, 99], [240, 199]]),
            (17, [[74, 134], [124, 18], [186, 94]]),
            (18, [[92, 128], [22, 244], [58, 157]]),
            (28, [[55, 44], [142, 146], [243, 238]]),
            (35, [[42, 29], [131, 129], [232, 217]]),
        ]:
            with self.subTest(frame=j):
                actual = frames[j, [20, 90, 152], [49, 160, 287], :2]
                np.testing.assert_allclose(actual, expected, atol=1)
