"""Exercise the shake pivot, red-channel offset, exposure and transparent rim."""

import subprocess
import unittest

from test_ae_media import MediaFixture, np


class ShakeRecedeTests(MediaFixture):
    def test_cut_and_exposure_return_to_identity(self):
        a, b = (128, 0, 0, 255), (0, 64, 128, 255)
        frames = self.render("shake-recede", n=31, width=7, height=9, colors=[a, b])
        self.assertEqual(frames[10], a)
        self.assertGreater(frames[11][2], 140)
        self.assertEqual(frames[11][0], 0)
        self.assertEqual(frames[-4:], [b] * 4)

    @unittest.skipIf(np is None, "Requires NumPy")
    def test_displaced_channel_and_clipped_first_plate(self):
        data = np.full((41, 180, 320, 4), 255, np.uint8)
        data[:, :, :, 0] = np.linspace(0, 255, 320)
        data[:, :, :, 1] = np.linspace(0, 255, 180)[:, None]
        data[:20, :, :, 2] = 0
        left, right, output = (self.root / name for name in ("a", "b", "out"))
        data[:20].tofile(left)
        data[20:].tofile(right)
        subprocess.run([
            self.binary, "--preset", "shake-recede", "--frames", "41",
            "--width", "320", "--height", "180", "--input-a", left,
            "--input-b", right, "--output", output,
        ], env=self.env, check=True, timeout=30)
        result = np.fromfile(output, np.uint8).reshape(data.shape)
        self.assertAlmostEqual(int(result[2, -1, 16, 3]), 96, delta=1)
        for frame, upper, lower in [
            (9, [45, 49, 0], [213, 215, 0]),
            (13, [67, 57, 0], [198, 187, 0]),
            (14, [89, 53, 255], [242, 204, 255]),
            (17, [71, 30, 255], [251, 207, 255]),
            (21, [46, 46, 255], [220, 218, 255]),
            (28, [40, 32, 255], [224, 213, 255]),
        ]:
            with self.subTest(frame=frame):
                sample = result[frame, [20, 152], [49, 287], :3]
                np.testing.assert_allclose(sample, [upper, lower], atol=1)
