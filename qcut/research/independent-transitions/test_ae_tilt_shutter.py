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

    def test_reject_invalid_shutter_values(self):
        for fields in (dict(fov=180), dict(samples=True), dict(samples=1),
                       dict(scale=0), dict(aperture=2), dict(center=-2)):
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                self.render_plane(**fields)
