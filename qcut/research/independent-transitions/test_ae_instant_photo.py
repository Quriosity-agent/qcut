"""Capture cadence, paper projection and reveal on generated RGB ramps."""

import subprocess
import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class InstantPhotoTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")
        self.recipe["graph"] = [dict(id="photo", op="instant-photo", inputs=["A", "B"])]

    def exposure(self, n, width=160, height=90):
        self.build(replace=True)
        a, b, out = (self.root / name for name in ("left", "right", "output"))
        data = np.ones((n, height, width, 4), dtype=np.uint8) * 255
        data[:, :, :, :3] = 0
        data[:n // 2, :, :, :3] = 25 + 5 * np.arange(n // 2)[:, None, None, None]
        data[:n // 2].tofile(a)
        data[n // 2:].tofile(b)
        out.unlink(missing_ok=True)
        subprocess.run([
            self.binary, "--preset", "ae-unit", "--frames", str(n), "--width", str(width),
            "--height", str(height), "--input-a", a, "--input-b", b, "--output", out,
        ], check=True, env=self.env, timeout=20)
        frames = np.fromfile(out, np.uint8).reshape(data.shape)
        np.testing.assert_array_equal(frames[[0, -1]], data[[0, -1]])
        return frames

    def test_shutter_captures_and_holds_before_departure(self):
        for count, middle in [(21, 34), (31, 47), (41, 75), (61, 112)]:
            with self.subTest(frames=count):
                frames = self.exposure(count)
                self.assertAlmostEqual(int(frames[count // 2, 45, 80, 0]), middle, delta=3)
                self.assertGreater(frames[count // 2, :, :, 0].max(), 225)
                self.assertLessEqual(frames[-2, 45, 80, 0], 1)

    def test_shutter_edge_and_projected_paper_corners(self):
        frames = self.exposure(25, 256, 144)
        # Native samples on this ramp isolate the moving edge, paper corner and blurred backdrop.
        for index, y, x, rgba in [
            (7, 7, 209, [55, 55, 55, 106]),
            (12, 70, 183, [65, 65, 65, 255]),
            (15, 143, 220, [0, 0, 0, 197]),
        ]:
            with self.subTest(frame=index, x=x, y=y):
                np.testing.assert_allclose(frames[index, y, x], rgba, rtol=0, atol=2)

    def test_spatial_shutter_and_backdrop_edges(self):
        frames = self.exposure(24, 256, 144)
        # Separate a shutter tap on the upper edge from the blurred background silhouette.
        for tick, y, x, expected in (
            (6, 33, 6, (35, 35, 35, 154)),
            (9, 44, 94, (38, 38, 38, 255)),
            (12, 14, 81, (0, 0, 0, 128)),
            (14, 61, 175, (210, 210, 210, 255)),
            (17, 89, 53, (117, 117, 117, 255)),
        ):
            with self.subTest(frame=tick, x=x, y=y):
                np.testing.assert_allclose(frames[tick, y, x], expected, rtol=0, atol=2)

    def test_vertical_clock_and_flash(self):
        frames = self.exposure(41, 90, 160)
        np.testing.assert_array_equal(frames[:8, 80, 45, 0], [25, 30, 30, 40, 40, 50, 50, 60])
        self.assertGreater(frames[11, 80, 45, 0], 150)
        self.assertLess(frames[20, 80, 45, 0], 95)

    def test_reject_duplicate_capture_and_missing_background(self):
        first = self.recipe["graph"][0]
        for graph in [[dict(first, inputs=["A"])], [first, dict(first, id="x", inputs=["photo", "B"])]]:
            with self.subTest(graph=graph), self.assertRaises(ValueError):
                self.recipe["graph"] = graph
                self.build(replace=True)
