"""Camera projection and changing blur directions with synthetic inputs."""

import subprocess
import unittest

from test_ae_media import A, B, MediaFixture, np


def panel(source="A", **changes):
    defaults = dict(source=source, primary=False, center=[0, 0, 0], size=[24, 24],
                    crop=[.5, .5, .5, .5, 1, 0], scale=1, rotation=[0, 0, 0, 0],
                    opacity=1, hide=0)
    return {**defaults, **changes}


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class OrbitTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def frames(self, panels, *passes, **changes):
        camera = dict(id="cards", op="orbit", panels=panels, distance=40, fov=90)
        self.recipe["graph"] = [{**camera, **changes}, *passes]
        self.build(replace=True)
        self.render(n=5, width=81, height=81)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 81, 81, 4)

    def test_orbit_scale_order_and_camera_distance(self):
        behind = panel("B", center=[0, 0, -80])
        stack = [panel(size=[40, 40]), behind, panel("B", scale=.5)]
        frames = self.frames(stack, depth=[[0, 0], [.25, 0], [.5, 30], [1, 30]])
        self.assertEqual(tuple(frames[1, 40, 40]), B)
        self.assertEqual(tuple(frames[1, 40, 47]), A)
        self.assertEqual(tuple(frames[1, 40, 55]), A)
        self.assertEqual(tuple(frames[2, 40, 55]), (0, 0, 0, 255))
        self.assertEqual(tuple(frames[2, 40, 47]), A)

    def test_camera_roll_and_steep_rotation(self):
        scene = [panel("B", center=[16, 0, 0])]
        straight = self.frames(scene)
        turned = self.frames(scene, tilt=90)
        self.assertEqual(tuple(straight[2, 40, 56]), B)
        self.assertEqual(tuple(turned[2, 56, 40]), B)
        self.assertEqual(tuple(turned[2, 40, 56]), (0, 0, 0, 255))
        edge = self.frames([panel("B", rotation=[0, 90, 0, 0])])
        self.assertTrue(np.all(edge[2, :, :39, :3] == 0))

    def test_crop_precedes_projection_on_a_high_frequency_card(self):
        stripes = panel(size=[160, 160], crop=[.5, .5, .5, .5, .5, 0])
        self.recipe["graph"] = [dict(id="cards", op="orbit", panels=[stripes], distance=40, fov=90)]
        self.build()
        left, right, out = (self.root / name for name in ("a", "b", "out"))
        row = bytes((0, 0, 0, 255, 255, 0, 0, 255)) * 4 + bytes((0, 0, 0, 255))
        left.write_bytes(row * 9)
        right.write_bytes(bytes(B) * 162)
        subprocess.run([self.binary, "--preset", "ae-unit", "--frames", "3", "--width", "9",
                        "--height", "9", "--input-a", left, "--input-b", right, "--output", out],
                       check=True, env=self.env, timeout=20)
        pixels = np.fromfile(out, np.uint8).reshape(3, 9, 9, 4)
        # The first pass samples even columns. A fused UV transform would hit red in between.
        self.assertTrue(np.all(pixels[1, 4, 3:6, 0] == 0))

    def test_sweep_includes_zero_degrees(self):
        blur = dict(id="sweep", op="sweep-blur", inputs=["cards"], amount=100,
                    degrees=[[0, 0], [.25, 0, "hold"], [.5, 90], [.75, 0]])
        frames = self.frames([panel("B")], blur)
        self.assertGreater(frames[1, 40, 54, 2], frames[2, 40, 54, 2])
        self.assertGreater(frames[2, 54, 40, 2], frames[1, 54, 40, 2])
        np.testing.assert_array_equal(frames[1], frames[3])

    def test_invalid_geometry_or_unknown_fields(self):
        for panels in ([], [panel()] * 33, [panel("C")], [panel(zoom=1)],
                       [panel(size=[0, 24])], [panel(rotation=[0, 0, 0])],
                       [panel(primary=1)], [panel(center=[0, 0, float("nan")])],
                       [panel(crop=[0, 0, 0, 0, 0, 0])]):
            with self.subTest(panels=panels), self.assertRaises(ValueError):
                self.frames(panels)
        for camera in (dict(distance=0), dict(fov=180), dict(depth=-10)):
            with self.assertRaises(ValueError):
                self.frames([panel()], **camera)
