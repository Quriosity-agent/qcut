"""Coverage, falloff and signed displacement of animated droplet lenses."""

import unittest
from unittest.mock import patch

from test_ae_media import A, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ApertureTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")

    def frame(self, *nodes, image=None):
        self.recipe["graph"] = list(nodes)
        with patch("import_ae_media.media_frames", return_value=[image]):
            self.build(replace=True)
        self.render(n=3, width=15, height=15)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 15, 15, 4)[1]

    def test_aperture_can_close_and_keeps_the_lens_center(self):
        lens = dict(id="lens", op="aperture", inputs=["A"], radius=32, convergence=85)
        frame = self.frame(lens)
        self.assertEqual(tuple(frame[7, 7]), A)
        self.assertFalse(frame[:2].any())
        self.assertFalse(self.frame(dict(lens, radius=0)).any())

    def test_zero_scale_skips_the_plate_even_at_the_center_pixel(self):
        plate = dict(source="image", asset="test", motion=dict(scale=[[0, 0, "hold"], [1, 1]]))
        white = np.full((15, 15, 4), 255, np.uint8)
        self.assertFalse(self.frame(dict(id="map", op="layers", layers=[plate]), image=white).any())

    def test_displacement_reverses_with_signed_depth(self):
        ramp = np.zeros((15, 15, 4), np.uint8)
        ramp[:, :, 0] = np.arange(15) * 10
        ramp[:, :, 1] = ramp[:, :, 0].T.copy()
        ramp[:, :, 3] = 255
        plate = dict(id="plate", op="layers", layers=[dict(source="image", asset="test")])
        for depth, expected in ((0, (70, 70)), (.2, (100, 40)), (-.2, (40, 100))):
            node = dict(id="shift", op="water-offset", inputs=["plate", "white"], depth=depth)
            white = dict(id="white", op="layers", base="white")
            result = self.frame(plate, white, node, image=ramp)
            self.assertTrue(np.allclose(result[7, 7, :2], expected, atol=1))

    def test_rejects_invalid_tracks_and_ports(self):
        for node in (dict(op="aperture", radius=-1), dict(op="aperture", convergence=101),
                     dict(op="aperture", inputs=["A", "B"]), dict(op="water-offset", depth=2)):
            with self.subTest(node=node), self.assertRaises(ValueError):
                self.frame(dict(node, id="invalid"))


if __name__ == "__main__":
    unittest.main()
