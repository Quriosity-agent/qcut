"""The outgoing plane holds its last pose for the exact handoff frame."""

import unittest
from unittest.mock import patch

from test_ae_media import A, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class TiltShutterTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def render_plane(self, frames=9, **fields):
        self.recipe["graph"] = [dict(id="result", op="tilt-shutter", **fields)]
        self.build(replace=True)
        self.render(width=61, height=37, n=frames)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(frames, 37, 61, 4)

    def test_flat_plane_and_back_face(self):
        self.assertTrue((self.render_plane()[4] == A).all())
        self.assertFalse(self.render_plane(pitch=145, previousPitch=145)[4].any())

    def test_handoff_depends_on_frame_interval(self):
        coverage = []
        for n in (8, 9, 17):
            pitch = [[0, 0], [.5, -90]]
            with patch("test_ae_media.B", (0, 0, 0, 0)):
                frames = self.render_plane(n, stop=.5, pitch=pitch, previousPitch=pitch)
            center = n // 2
            self.assertTrue((frames[center - 1] == frames[center]).all())
            self.assertFalse(frames[center + 1].any())
            coverage.append(frames[center, :, :, 3].sum())
        self.assertEqual(coverage[0], coverage[1])
        self.assertGreater(coverage[1], coverage[2])

    def test_fixed_corner_preserves_position_when_scaling(self):
        placement = dict(pivot=[0, 0], position=[0, 0, 0])
        image = self.render_plane(placement=placement, scale=.5, previousScale=.5)[4]
        self.assertTrue((image[5, 5] == A).all())
        self.assertFalse(image[20:, :, :].any())
        self.assertFalse(image[:, 32:, :].any())

    def test_tilt_path_moves_in_depth_and_holds_final_pose(self):
        path = [0, .5, [.25, 0, .75, 1], [.5, .5, 0], [.5, .5, 1], [.5, .5, 1]]
        pose = dict(pivot=[.5, .5], position=[.5, .5, 0], path=path, lag=.04)
        frames = self.render_plane(placement=pose)
        self.assertGreater(frames[1, :, :, 3].sum(), frames[5, :, :, 3].sum())
        self.assertTrue((frames[5] == frames[7]).all())
        self.assertTrue((frames[7, 18, 30] == A).all())

    def test_reject_malformed_placement(self):
        pose = dict(pivot=[.5, .5], position=[0, 0, 0])
        for fields in (dict(pivot=[]), dict(position=[1, 1, float("nan")]),
                       dict(path=[]), dict(lag=-1), dict(extra=1),
                       dict(path=[1, 0, [0, 0, 1, 1], [], [], []])):
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                self.render_plane(placement={**pose, **fields})

    def test_reject_invalid_shutter_values(self):
        for fields in (dict(fov=180), dict(samples=True), dict(samples=1),
                       dict(scale=0), dict(aperture=2), dict(center=-2)):
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                self.render_plane(**fields)
