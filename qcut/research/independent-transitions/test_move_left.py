"""Black-box tests for the independent RGBA8 transition executable."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


def opaque(rgba):
    return bytes(255 if i % 4 == 3 else value for i, value in enumerate(rgba))


class MoveLeftTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        build = tempfile.TemporaryDirectory()
        cls.addClassCleanup(build.cleanup)
        cls.binary = Path(build.name) / "transition"
        source = Path(__file__).resolve().with_name("transition-cli.cpp")
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        subprocess.run(
            [*compiler, "-std=c++20", "-O2", source, "-o", cls.binary],
            check=True, timeout=90,
        )

    def setUp(self):
        folder = tempfile.TemporaryDirectory(prefix="左移 test ")
        self.addCleanup(folder.cleanup)
        self.a, self.b, self.out = (Path(folder.name) / key for key in ("a", "b", "out"))
        self.a.write_bytes(bytes(range(16)))
        self.b.write_bytes(bytes(range(40, 56)))

    def invoke(
        self, *, frames=2, width=4, height=1, output=None, preset="move-left",
        error=None, extra=(),
    ):
        command = [
            self.binary, "--preset", preset, "--input-a", self.a, "--input-b", self.b,
            "--output", output or self.out, "--frames", str(frames),
            "--width", str(width), "--height", str(height), *extra,
        ]
        result = subprocess.run(command, capture_output=True, text=True, timeout=10)
        if error:
            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertIn(error, result.stderr)
            if output is None:
                self.assertFalse(self.out.exists())
            return
        self.assertEqual(result.returncode, 0, result.stderr)
        return (output or self.out).read_bytes()

    def test_centered_window_advances_only_one_input_at_a_time(self):
        # At width 2048 the eight quintic intervals land on exact pixel boundaries.
        def frame(tag):
            return b"".join(bytes((x % 256, tag, x // 256, 255)) for x in range(2048))

        a = [frame(i) for i in range(6)]
        b = [frame(i + 100) for i in range(6)]
        self.a.write_bytes(b"".join(a))
        self.b.write_bytes(b"".join(b))
        middle = [
            (3, 0, 1), (4, 0, 32), (5, 0, 243), (5, 0, 1024),
            (5, 1, 1805), (5, 2, 2016), (5, 3, 2047),
        ]
        rendered = [a[i][4 * x:] + b[j][:4 * x] for i, j, x in middle]
        # B4 is the first suffix frame for N=8 and the exact endpoint for N=9.
        expected = a[:3] + rendered + b[4:]
        for n in (8, 9):
            with self.subTest(frames=n):
                actual = self.invoke(width=2048, frames=n)
                stride = len(a[0])
                self.assertEqual(len(actual), len(expected) * stride)
                for i, wanted in enumerate(expected):
                    start = i * stride
                    self.assertEqual(actual[start:start + stride], wanted, f"frame {i}")
                self.out.unlink()

    def test_axis_motion_moves_both_sources_but_wipes_keep_coordinates(self):
        a = b"".join(bytes((level, 10, 20, 255)) for level in (10, 20, 30, 40))
        b = b"".join(bytes((level, 50, 60, 255)) for level in (50, 60, 70, 80))
        self.a.write_bytes(a)
        self.b.write_bytes(b)
        for preset, expected in {
            "move-down": b[8:] + a[:8],
            "move-up": a[8:] + b[:8],
        }.items():
            with self.subTest(preset=preset):
                self.assertEqual(self.invoke(preset=preset, width=2, height=2), a + expected)
                self.out.unlink()

        self.a.write_bytes(bytes([10, 20, 30, 255]) * 4)
        self.b.write_bytes(bytes([40, 50, 60, 255]) * 4)
        for preset, row in {
            "wipe-left": [10, 10, 40, 40],
            "wipe-right": [40, 40, 10, 10],
            "dissolve": [25, 25, 25, 25],
        }.items():
            with self.subTest(preset=preset):
                output = self.invoke(preset=preset)
                self.assertEqual(list(output[16:32:4]), row)
                self.out.unlink()

    def test_band_slide_matches_bridge_on_pixel_center_wipes(self):
        width, height = 96, 45
        a = b"".join(
            bytes((round(x * 255 / (width - 1)), round(y * 255 / (height - 1)), 255, 255))
            for y in range(height) for x in range(width)
        )
        b = bytes((0, 0, 0, 255)) * (width * height)
        self.a.write_bytes(a * 10)
        self.b.write_bytes(b * 11)
        result = self.invoke(preset="band-slide", width=width, height=height, frames=21)
        self.assertEqual(result[:len(a)], a)
        self.assertEqual(result[-len(b):], b)
        # Both 30% and 70% intersect pixel centers at this height.
        for x, y, rgb in [
            (9, 11, (146, 68, 255)), (9, 12, (79, 38, 137)), (9, 13, (0, 0, 0)),
            (48, 22, (13, 69, 146)), (9, 32, (0, 0, 0)), (9, 33, (9, 11, 16)),
            (25, 34, (98, 105, 149)), (25, 35, (164, 167, 232)),
        ]:
            with self.subTest(x=x, y=y):
                offset = ((10 * height + y) * width + x) * 4
                self.assertEqual(result[offset + 3], 255)
                for actual, expected in zip(result[offset:offset + 3], rgb):
                    self.assertAlmostEqual(actual, expected, delta=1)

    def test_circle_split_matte_overlap_and_blur(self):
        width, height = 160, 90

        def ramp(incoming):
            def pixel(x, y):
                if incoming:
                    return bytes((0, (x * 11 + y * 7) % 256, 255, 255))
                return bytes((255, (x * 3 + y * 5) % 256, 0, 255))
            return b"".join(pixel(x, y) for y in range(height) for x in range(width))

        a, b = ramp(False), ramp(True)
        self.a.write_bytes(a * 50)
        self.b.write_bytes(b * 51)
        result = self.invoke(preset="circle-split", width=width, height=height, frames=101)
        self.assertEqual(len(result), len(a) * 101)
        self.assertEqual(result[:len(a)], a)
        self.assertEqual(result[-len(b):], b)
        # At exactly 48%, the two mattes overlap. A is still visible at the rim.
        for frame, x, y, rgb in [
            (25, 72, 27, (255, 94, 0)),
            (40, 10, 29, (255, 185, 0)),
            (47, 78, 10, (255, 107, 0)),
            (48, 78, 10, (63, 121, 192)),
            (48, 72, 27, (0, 103, 255)),
            (49, 78, 10, (0, 135, 255)),
            (50, 10, 29, (0, 52, 255)),
            (60, 106, 35, (0, 31, 255)),
            (75, 72, 27, (0, 227, 255)),
            (86, 72, 27, (0, 213, 255)),
        ]:
            with self.subTest(frame=frame, x=x, y=y):
                offset = ((frame * height + y) * width + x) * 4
                self.assertEqual(result[offset + 3], 255)
                for actual, expected in zip(result[offset:offset + 3], rgb):
                    self.assertAlmostEqual(actual, expected, delta=1)

    def test_smoke_matches_bridge_gradient_through_flash_and_warp(self):
        width, height = 320, 180
        ramp = b"".join(
            bytes((round(x * 255 / (width - 1)), round(y * 255 / (height - 1)), 255, 255))
            for y in range(height) for x in range(width)
        )
        black = bytes((0, 0, 0, 255)) * width * height
        self.a.write_bytes(ramp * 22)
        self.b.write_bytes(black * 23)
        result = self.invoke(preset="smoke", width=width, height=height, frames=45)
        self.assertEqual(len(result), len(ramp) * 45)
        self.assertEqual(result[:len(ramp)], ramp)
        self.assertEqual(result[-len(ramp):], black)
        # Raw RGBA samples from the 1.5 s bridge window before video encoding.
        for frame, x, y, rgb in [
            (1, 48, 36, (38, 51, 249)),
            (6, 48, 36, (110, 164, 255)),
            (9, 236, 65, (180, 145, 255)),
            (11, 300, 171, (149, 188, 191)),
            (22, 48, 36, (43, 73, 128)),
            (22, 236, 65, (78, 87, 128)),
            (34, 160, 90, (29, 43, 58)),
            (42, 300, 171, (8, 11, 12)),
        ]:
            with self.subTest(frame=frame, x=x, y=y):
                offset = ((frame * height + y) * width + x) * 4
                self.assertEqual(result[offset + 3], 255)
                for actual, expected in zip(result[offset:offset + 3], rgb):
                    self.assertAlmostEqual(actual, expected, delta=1)

    def test_strobe_restarts_its_hold_sequence_at_each_cut(self):
        for sequence in ("ABABBBAABBABAABBB", "ABABBBBAAABBBAABAAAABBBBAAAAAB"):
            with self.subTest(length=len(sequence)):
                n = len(sequence)
                a, b = bytes([255, 0, 0, 255]), bytes([0, 0, 255, 255])
                self.a.write_bytes(a * (n // 2))
                self.b.write_bytes(b * (n - n // 2))
                result = self.invoke(preset="strobe", frames=n, width=1)
                self.assertEqual(result, b"".join(a if key == "A" else b for key in sequence))
                self.out.unlink()

    def test_shortest_windows_and_input_order(self):
        a, b = self.a.read_bytes(), self.b.read_bytes()
        # Native lab bytes. Translucent inputs are composited, and the middle frame is opaque.
        middle = bytes([66, 69, 73, 255, 78, 82, 85, 255, 73, 77, 79, 255, 86, 88, 92, 255])
        self.assertEqual(self.invoke(), a + middle)
        self.out.unlink()
        self.a.write_bytes(b)
        self.b.write_bytes(a + b)
        middle = bytes([120, 123, 127, 255, 130, 133, 136, 255, 71, 75, 79, 255, 84, 88, 92, 255])
        self.assertEqual(self.invoke(frames=3), b + middle + b)

    def test_shortest_windows_move_opaque_pixels_unchanged(self):
        a, b = opaque(self.a.read_bytes()), opaque(self.b.read_bytes())
        self.a.write_bytes(a)
        self.b.write_bytes(b)
        self.assertEqual(self.invoke(), a + a[8:] + b[:8])
        self.out.unlink()
        self.a.write_bytes(b)
        self.b.write_bytes(a + b)
        self.assertEqual(self.invoke(frames=3), b + b[8:] + a[:8] + b)

    def test_half_texels_clamp_at_seam_and_interpolate_straight_alpha(self):
        a = bytes([0, 0, 0, 0, 10, 20, 30, 1, 110, 90, 120, 120])
        b = bytes([250, 20, 0, 0, 0, 10, 20, 255, 1, 2, 3, 4])
        # Native lab bytes, except the third: the CPU rounds 133.5 up to 134, native has 133.
        mid = bytes([104, 97, 134, 255, 250, 20, 0, 255, 128, 25, 10, 255])
        row = bytes([2, 3, 4, 5]) * 3
        self.a.write_bytes(a + row)
        self.b.write_bytes(b + row)
        self.assertEqual(self.invoke(width=3, height=2), a + row + mid + bytes([8, 12, 16, 255]) * 3)

    def test_half_texels_of_opaque_inputs_clamp_at_seam_and_interpolate(self):
        a = opaque([0, 0, 0, 0, 10, 20, 30, 0, 110, 90, 120, 0])
        b = opaque([250, 20, 0, 0, 0, 10, 20, 0, 1, 2, 3, 0])
        # A keeps the pixel centered on the seam and wraps it to its first column.
        mid = opaque([60, 55, 75, 0, 0, 0, 0, 0, 125, 15, 10, 0])
        row = opaque([2, 3, 4, 0]) * 3
        self.a.write_bytes(a + row)
        self.b.write_bytes(b + row)
        self.assertEqual(self.invoke(width=3, height=2), a + row + mid + row)

    def test_push_seam_samples_wrapped_edge_with_underlay(self):
        width, height = 32, 3
        alphas = (255, 128, 0)
        a = b"".join(bytes((10, x, y, alpha)) for y, alpha in enumerate(alphas)
                     for x in range(width))
        b = b"".join(bytes((190, x, 20, 255)) for _ in alphas for x in range(width))
        self.a.write_bytes(a * 4)
        self.b.write_bytes(b * 4)
        for preset, seam in (("move-left", 31), ("move-right", 0)):
            with self.subTest(preset=preset):
                actual = self.invoke(preset=preset, frames=8, width=width, height=height)
                # At t=1/4 the quintic shift lands exactly half a pixel from the edge.
                for y, expected in enumerate(((10, 0, 0, 255), (105, 0, 11, 255), (200, 0, 22, 255))):
                    start = 2 * len(a) + 4 * (width * y + seam)
                    self.assertEqual(actual[start:start + 4], bytes(expected))
                self.out.unlink()

    def test_vertical_push_gives_a_row_on_the_seam_to_the_same_image_as_the_gpu(self):
        a, b = bytes((10, 120, 30, 255)), bytes((190, 50, 210, 255))
        # 13 frames count progress in twelfths. The seam halves frame 6, so it runs through the center
        # of the middle row of an odd height. Depending on the size, the GPU rounds that row to the
        # image above or below. The even heights have no such row.
        for width, height, above in (
            (1, 1, 1), (90, 159, 80), (3, 3, 1), (5, 5, 2), (90, 158, 79), (90, 160, 80),
        ):
            self.a.write_bytes(a * (width * height * 6))
            self.b.write_bytes(b * (width * height * 7))
            for preset, upper, lower in (("move-up", a, b), ("move-down", b, a)):
                with self.subTest(preset=preset, width=width, height=height):
                    frames = self.invoke(preset=preset, frames=13, width=width, height=height)
                    self.out.unlink()
                    expected = upper * (width * above) + lower * (width * (height - above))
                    self.assertEqual(len(frames), 13 * len(expected))
                    self.assertEqual(frames[6 * len(expected):7 * len(expected)], expected)

    def test_fractional_motion_on_both_sides_of_cut(self):
        a = b"".join(bytes((16 * x, 0, 0, 255)) for x in range(16))
        b = b"".join(bytes((0, 0, 16 * x, 255)) for x in range(16))
        self.a.write_bytes(a * 2)
        self.b.write_bytes(b * 3)
        result = self.invoke(width=16, frames=5)
        # The shifts are 0.25 and 15.75 px. Neither seam may blend A with B.
        self.assertEqual(result[64:68], bytes([4, 0, 0, 255]))
        self.assertEqual(result[124:128], a[-4:])
        self.assertEqual(result[192:196], b[:4])
        self.assertEqual(result[196:200], bytes([0, 0, 12, 255]))

    def test_normalized_blends_and_translucent_backing(self):
        a = bytes((33, 46, 17, 255, 12, 240, 242, 255, 64, 20, 12, 128, 0, 0, 0, 0))
        b = bytes((39, 52, 14, 255, 13, 241, 241, 255, 12, 26, 32, 63, 27, 11, 55, 128))
        self.a.write_bytes(a * 6)
        self.b.write_bytes(b * 7)
        # Native four-pixel probes cover rounding ties, additive saturation and a translucent pair.
        expected = {
            "dissolve": {
                1: (34, 47, 17, 255, 12, 240, 242, 255, 103, 46, 38, 255, 28, 11, 57, 255),
                6: (36, 49, 16, 255, 13, 241, 241, 255, 91, 54, 51, 255, 34, 14, 69, 255),
                11: (39, 52, 14, 255, 13, 241, 241, 255, 78, 61, 64, 255, 39, 16, 80, 255),
            },
            "overlay": {
                1: (39, 55, 19, 255, 14, 242, 244, 255, 118, 54, 46, 232, 34, 14, 69, 128),
                3: (53, 72, 24, 255, 19, 247, 249, 255, 143, 76, 69, 232, 47, 19, 96, 128),
                6: (72, 98, 31, 255, 25, 255, 255, 255, 181, 107, 102, 232, 67, 27, 137, 128),
                9: (43, 60, 16, 255, 13, 248, 248, 255, 120, 71, 72, 226, 42, 16, 99, 160),
                11: (38, 52, 13, 255, 12, 243, 243, 255, 88, 63, 66, 222, 38, 15, 85, 181),
            },
        }
        for preset, samples in expected.items():
            with self.subTest(preset=preset):
                frames = self.invoke(preset=preset, frames=13, output=self.out.with_name(preset))
                self.assertEqual(frames[:len(a)], a)
                self.assertEqual(frames[-len(b):], b)
                for k, frame in samples.items():
                    self.assertEqual(frames[k * len(a):(k + 1) * len(a)], bytes(frame), f"frame {k}")

    def test_rejects_invalid_options(self):
        for key, values in (
            ("frames", (0, -1, 1201, "2.0", "2x")),
            ("width", (0, "4x", 16385, "4294967296")),
            ("height", (-1, 16385)),
        ):
            for value in values:
                with self.subTest(key=key, value=value):
                    self.invoke(error="Invalid --" + key, **{key: value})
        self.invoke(preset="move-nowhere", error="Unsupported transition preset")
        self.invoke(extra=("--frames", "4"), error="Expected")

    def test_rejects_short_clips_and_partial_frames(self):
        self.invoke(frames=1, error="at least two")
        self.invoke(frames=3, error="fit both")
        self.b.write_bytes(bytes(32))
        self.invoke(frames=4, error="fit both")
        for path in (self.a, self.b):
            original = path.read_bytes()
            for length in (0, 15, 17):
                with self.subTest(path=path.name, length=length):
                    path.write_bytes(bytes(length))
                    self.invoke(error="Invalid RGBA")
            path.write_bytes(original)
        self.b.unlink()
        self.invoke(error="Invalid input")

    def test_never_overwrites_outputs_or_input_aliases(self):
        self.out.write_bytes(b"keep")
        hard = self.out.with_name("hard")
        soft = self.out.with_name("soft")
        dangling = self.out.with_name("dangling")
        missing = self.out.with_name("missing")
        os.link(self.a, hard)
        soft.symlink_to(self.b)
        dangling.symlink_to(missing)
        for path in (self.a, self.b, self.out, hard, soft, dangling):
            with self.subTest(output=path.name):
                self.invoke(output=path, error="exclusive")
        self.assertEqual(self.out.read_bytes(), b"keep")
        self.assertEqual(self.a.read_bytes(), bytes(range(16)))
        self.assertEqual(self.b.read_bytes(), bytes(range(40, 56)))
        self.assertTrue(hard.samefile(self.a))
        self.assertTrue(soft.is_symlink() and dangling.is_symlink())
        self.assertFalse(missing.exists())


if __name__ == "__main__":
    unittest.main()
