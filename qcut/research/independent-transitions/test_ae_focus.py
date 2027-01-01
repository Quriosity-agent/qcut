"""Regression checks for media-free Lumi push and two-sided mesh transitions."""

import subprocess
import unittest

from test_ae_media import A, B, MediaFixture


class FocusTests(MediaFixture):
    def test_presets_need_no_plates(self):
        subprocess.run(
            [self.binary, "--check-presets", "speed-push", "exposure-push", "twister"],
            env=self.env, check=True, timeout=5,
        )

    def test_push_cut_stays_on_left_at_midpoint(self):
        frames = self.render("speed-push", n=41, width=13, height=7)
        self.assertEqual(frames, [A] * 21 + [B] * 20)

    def test_speed_push_skips_the_downsample_at_the_blur_end(self):
        width, height, count = 13, 9, 15
        dark, light = bytes((0, 0, 0, 255)), bytes((255, 255, 255, 255))
        center = width * height // 2
        spot = dark * center + light + dark * center
        pixels = self._render_video(
            "speed-push", count, width, height,
            dark * (width * height * (count // 2)), spot * (count - count // 2),
        )
        # At 4/7 progress the clock reaches 1.1s. Only radial zoom remains.
        offset = 4 * (8 * width * height + center)
        self.assertEqual(pixels[offset:offset + 4], light)

    def test_channel_thresholds_and_tiny_mirrored_kernel(self):
        reference = [A, (174, 46, 28, 255), (207, 109, 97, 255), (79, 20, 176, 255),
                     (17, 30, 238, 255), B]
        for width, height in ((1, 1), (7, 13), (251, 9)):
            with self.subTest(width=width, height=height):
                frames = self.render("exposure-push", n=41, width=width, height=height)
                self.assertEqual(frames[5:31:5], reference)

    def test_fold_reveals_both_sides_and_preserves_transparent_margin(self):
        width, height = 320, 180
        frames = self.render("twister", n=41, width=width, height=height)
        self.assertEqual(frames[10:31:5], [(0, 0, 0, 0)] * 5)
        rgba = (self.root / "twister.rgba").read_bytes()

        def pixel(frame, x, y):
            start = 4 * ((frame * height + y) * width + x)
            return tuple(rgba[start:start + 4])

        self.assertEqual(pixel(10, 160, 90), (155, 15, 0, 255))
        self.assertEqual(pixel(20, 160, 90), B)
        self.assertGreater(pixel(17, 230, 42)[0], pixel(17, 230, 42)[2])
        self.assertLess(pixel(17, 108, 134)[0], pixel(17, 108, 134)[2])
        self.assertLessEqual(abs(pixel(17, 160, 90)[3] - 236), 2)

    def test_negative_zoom_reflects_at_image_edge(self):
        width, height = 65, 37
        left, right, output = (self.root / name for name in ("a", "b", "result"))
        black = bytes((0, 0, 0, 255))
        red = bytes((255, 0, 0, 255))
        left.write_bytes(black * (width * height * 4))
        right.write_bytes((red + black * (width - 1)) * (height * 5))
        subprocess.run([
            self.binary, "--preset", "exposure-push", "--frames", "9",
            "--width", str(width), "--height", str(height), "--input-a", left,
            "--input-b", right, "--output", output,
        ], check=True, env=self.env, timeout=10)
        data = output.read_bytes()
        middle = 4 * width * (4 * height + height // 2)
        self.assertGreater(data[middle], 0)
        self.assertLess(data[middle], 90)


if __name__ == "__main__":
    unittest.main()
