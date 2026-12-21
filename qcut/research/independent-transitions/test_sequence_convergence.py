"""Convergence uses all four motion fields on the same 60-frame clock."""

import subprocess
import unittest
from unittest.mock import patch

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ConvergenceTests(MediaFixture):
    def plates(self, count=60):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="convergence", frames=60,
                           resourceId="123", packageHash="a" * 32)
        root = self.resource.parent
        for key in ("seq/in", "mp4", "image"):
            (root / key).mkdir(parents=True)
        for i in range(60):
            Image.new("RGB", (720, 720), (i, 0, 0)).save(root / f"seq/in/in_{i:02}.png")
        for key, side in (("filter", 512), ("mask", 500), ("dark", 1080)):
            if key == "filter":
                y, x = np.indices((side, side))
                rgb = np.stack((x % 64, y % 64, 8 * (y // 64) + x // 64), axis=-1)
                image = Image.fromarray(np.rint(rgb * (255 / 63)).astype(np.uint8))
            else:
                image = Image.new("RGB", (side, side))
            image.save(root / f"image/{key}.png")
        for key in ("Dark", "Middle", "Light", "Highlight"):
            (root / f"mp4/offset{key}.mp4").touch()

        def flow(path, packed):
            self.assertFalse(packed)
            length = count if path.stem == "offsetHighlight" else 60
            yield from [np.full((500, 500, 4), 128, np.uint8)] * length

        with patch("ae_video.decode_video", side_effect=flow) as decoder:
            self.build()
            self.assertEqual(decoder.call_count, 4)
        return flow

    def test_spark_clock_and_endpoints(self):
        self.plates()
        black = (0, 0, 0, 255)
        frames = self.render("seq-unit", n=121, width=11, height=7, colors=(black, black))
        for index in (1, 19, 60, 119):
            level = index // 2
            # Both input layers apply the same spark before the screen blend.
            red = round(level * (2 - level / 255))
            self.assertEqual(frames[index], (red, 0, 0, 255))
        self.assertEqual(self.render("seq-unit", n=5, width=7, height=11,
                                     colors=(black, black))[2], frames[60])

    def render_pattern(self, count, left, right, label):
        height, width = left.shape[:2]
        half = count // 2
        a, b, out = (self.root / name for name in ("a", "b", f"{label}.rgba"))
        a.write_bytes(left.tobytes() * half)
        b.write_bytes(right.tobytes() * (count - half))
        subprocess.run([
            self.binary, "--preset", "seq-unit", "--frames", str(count),
            "--width", str(width), "--height", str(height), "--input-a", a,
            "--input-b", b, "--output", out,
        ], env=self.env, check=True, timeout=20)
        return np.fromfile(out, dtype=np.uint8).reshape(count, height, width, 4)

    def test_background_uses_incoming_grain_and_independent_clock(self):
        from PIL import Image

        flow = self.plates()
        black = np.zeros((36, 64, 4), np.uint8)
        black[..., 3] = 255
        ramp = black.copy()
        ramp[..., 2] = np.arange(64) * 4
        masked = self.render_pattern(41, black, ramp, "masked")
        path = self.resource.parent / "image/mask.png"
        Image.new("RGB", (500, 500), "white").save(path)
        with patch("ae_video.decode_video", side_effect=flow):
            self.build(replace=True)
        filled = self.render_pattern(41, black, ramp, "filled")

        # Tick 23/89 lands strictly between samples 10 and 11.
        np.testing.assert_array_equal(masked[:11], filled[:11])
        self.assertGreater(int(filled[11, ..., 2].sum()), int(masked[11, ..., 2].sum()))
        # This column is outside foreground coverage. Only the warped ramp varies by row.
        self.assertFalse(masked[15, :, 57, 2].any())
        column = filled[15, :, 57, 2]
        self.assertGreater(np.ptp(column), 0)
        self.assertTrue(np.all((column >= 86) & (column <= 99)))

    def test_outgoing_grain_uses_cut_cadence(self):
        self.plates()
        width, height = 37, 23
        gradient = np.arange(width * height * 4, dtype=np.uint8).reshape(height, width, 4)
        gradient[..., 3] = 255

        def render(count):
            return self.render_pattern(count, gradient, gradient[:, ::-1], count)

        full = render(41)
        np.testing.assert_array_equal(full[:-1], render(40))
        self.assertFalse(np.array_equal(full[6], render(21)[3]))

    def test_luminance_band_spread(self):
        self.plates()
        middle = {}
        for gray in (48, 110, 190, 230):
            source = (gray, gray, gray, 255)
            self.render("seq-unit", n=17, width=64, height=36,
                        colors=(source, (0, 0, 0, 255)))
            output = np.fromfile(self.root / "seq-unit.rgba", np.uint8).reshape(17, 36, 64, 4)
            # The synthetic sparks affect only red. Green isolates the keyed layers.
            green = output[..., 1]
            self.assertTrue(np.all(output[..., 3] == 255))
            self.assertFalse(green[12:].any())
            peak = int(green[5].max())
            if gray == 48:
                self.assertLessEqual(peak, gray + 1)
            else:
                self.assertGreater(peak, gray + 5)
            middle[gray] = green[8].mean() / gray

        self.assertLess(middle[48], .3)
        self.assertGreater(middle[110], .4)
        self.assertLess(middle[190], .4)
        self.assertGreater(middle[230], .45)

    def test_truncated_motion_field(self):
        with self.assertRaisesRegex(ValueError, "Incomplete convergence plate"):
            self.plates(count=59)


if __name__ == "__main__":
    unittest.main()
