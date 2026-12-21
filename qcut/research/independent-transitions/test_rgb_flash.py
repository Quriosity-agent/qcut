"""Native two-pulse timings, RGB separation and transparency on generated charts."""

import subprocess
import unittest
from unittest.mock import patch

from test_ae_media import MediaFixture


PRESET = "lua-rgb-flash"


class RgbFlashTests(MediaFixture):
    def test_first_pulse_and_early_cut(self):
        samples = {
            5: (179, 20, 0), 9: (255, 117, 0), 11: (224, 30, 0), 13: (180, 20, 0),
            16: (255, 122, 0), 18: (255, 255, 0), 19: (0, 255, 255),
            21: (0, 158, 255), 26: (0, 36, 238), 31: (0, 20, 200),
        }
        for width, height in [(1, 1), (160, 90)]:
            frames = self.render(PRESET, n=41, width=width, height=height)
            for frame, rgb in samples.items():
                with self.subTest(width=width, frame=frame):
                    self.assertEqual(frames[frame], (*rgb, 255))

    def test_exposure_over_translucent_blue_target(self):
        with patch("test_ae_media.A", (50, 120, 180, 120)), patch(
            "test_ae_media.B", (20, 90, 30, 120)
        ):
            frames = self.render(PRESET, n=31, width=96, height=54)
        self.assertEqual(frames[5], (193, 255, 255, 235))
        self.assertEqual(frames[10], (97, 239, 255, 235))
        self.assertEqual(frames[19], (81, 230, 164, 235))
        self.assertEqual(frames[29], (56, 204, 126, 235))

    def test_edge_clamping_and_channel_radii(self):
        samples = {
            (96, 54): ((205.48, 209.99, 203.90), (194.31, 206.72, 192.89)),
            (54, 96): ((168.24, 173.05, 165.00), (163.26, 175.37, 159.76)),
            (388, 220): ((155.11, 159.29, 150.08), (167.28, 176.73, 158.37)),
        }
        for (width, height), expected in samples.items():
            paths = [self.root / f"source-{i}" for i in range(2)]
            for i, path in enumerate(paths):
                image = b"".join(
                    bytes((230, 225, 213, 255) if x < 3 or y < 3 or (3*x + 2*y + 13*i) % 61 < 6
                          else (40, 45, 32, 255))
                    for y in range(height) for x in range(width)
                )
                path.write_bytes(image * (20 + i))
            out = self.root / f"chart-{width}.rgba"
            subprocess.run([
                self.binary, "--preset", PRESET, "--frames", "41", "--width", str(width),
                "--height", str(height), "--input-a", paths[0], "--input-b", paths[1],
                "--output", out,
            ], check=True, env=self.env, timeout=20)
            pixels = out.read_bytes()
            stride = width * height * 4
            self.assertEqual(len(pixels), stride * 41)
            for i, target in zip((9, 21), expected):
                frame = pixels[i*stride:(i+1)*stride]
                for channel, value in enumerate(target):
                    with self.subTest(width=width, frame=i, channel=channel):
                        self.assertAlmostEqual(sum(frame[channel::4]) / (width * height),
                                               value, delta=.4)


if __name__ == "__main__":
    unittest.main()
