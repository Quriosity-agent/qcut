"""Curved motion, mirrored edges, and sequence sampling without external assets."""

import unittest
from unittest.mock import patch

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class ArcShutterTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")
        self.layer = dict(id="art", op="layers", layers=[dict(source="image", asset="test")])
        self.path = [[0, 1, .33, 0, .66, 1, .5, .5, .5, .5, .5, .5, .5, .5]]
        self.arc = dict(id="arc", op="arc-shutter", inputs=["art"], path=self.path)
        self.plate = np.zeros((8, 8, 4), np.uint8)
        self.plate[..., 0] = np.arange(8) * 25
        self.plate[..., 1] = np.arange(8)[:, None] * 20
        self.plate[..., 3] = 255

    def draw(self, *nodes, frames=None):
        self.recipe["graph"] = [self.layer, *nodes]
        with patch("import_ae_media.media_frames", return_value=frames or [self.plate]):
            self.build(replace=True)
        self.render(n=5, width=8, height=8)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 8, 8, 4)

    def test_rotation_and_mirror(self):
        np.testing.assert_array_equal(self.draw(self.arc)[1], self.plate)
        frame = self.draw(dict(self.arc, degrees=90))[2]
        np.testing.assert_array_equal(frame, np.rot90(self.plate, -1))
        path = [[0, 1, .33, 0, .66, 1, 1, .5, 1, .5, 1, .5, 1, .5]]
        frame = self.draw(dict(self.arc, path=path))[1]
        np.testing.assert_array_equal(frame, self.plate[:, [3, 2, 1, 0, 0, 1, 2, 3]])

    def test_two_endpoint_shutter(self):
        arc = dict(self.arc, degrees=[[0, 0, "hold"], [.5, 180]],
                   lag=.25, samples=2, center=-1, aperture=1)
        frame = self.draw(arc)
        np.testing.assert_array_equal(frame[1], self.plate)
        np.testing.assert_array_equal(frame[3], self.plate[::-1, ::-1])
        self.assertTrue((frame[2, ..., 0] == 88).all())
        self.assertTrue((frame[2, ..., 1] == 70).all())

    def test_floor_after_long_sequence_time_interpolation(self):
        frames = [np.full((8, 8, 4), (n, 0, 0, 255), np.uint8) for n in range(8)]
        self.layer["layers"][0].update(fps=3, span=60, clock="floor")
        data = self.draw(frames=frames)
        self.assertEqual(data[1:4, 0, 0, 0].tolist(), [0, 1, 2])
        self.layer["layers"][0]["clock"] = "round"
        self.assertEqual(self.draw(frames=frames)[1, 0, 0, 0], 1)

    def test_clip_and_straight_add(self):
        self.plate[..., 3] = 80
        gain = dict(id="gain", op="clip-exposure", inputs=["art"], amount=2.2)
        self.assertEqual(self.draw(gain)[1, 0, 7, 0], 80)
        merged = dict(id="merge", op="straight-add", inputs=["gain", "B"])
        self.assertEqual(self.draw(gain, merged)[1, 0, 7].tolist(), [255, 20, 200, 255])

    def test_invalid_path_or_sampling(self):
        for field, value in (("samples", 1), ("samples", 65), ("lag", -1), ("path", []),
                             ("path", [*self.path, *self.path]), ("degrees", float("nan"))):
            with self.subTest(field=field), self.assertRaises(ValueError):
                self.draw(dict(self.arc, **{field: value}))
