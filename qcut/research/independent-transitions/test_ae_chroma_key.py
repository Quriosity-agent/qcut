"""Chroma matte and shared texture ordering checks on synthetic plates."""

import unittest
from unittest.mock import patch

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class ChromaKeyTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def keyed(self, **fields):
        plate = np.full((16, 32, 4), (32, 150, 80, 255), np.uint8)
        plate[:, 16:] = (180, 20, 0, 255)
        self.recipe["graph"] = [
            dict(id="source", op="layers", layers=[dict(source="image", asset="plate")]),
            dict(id="key", op="chroma-key", inputs=["source"], **fields),
        ]
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build(replace=True)
        self.render(width=32, height=16, n=3)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 16, 32, 4)[1]

    def test_green_and_red_survive_opposite_keys(self):
        for first in (False, True):
            keyed = self.keyed(color=[32 / 255, 150 / 255, 80 / 255], threshold=.3,
                               smoothness=.5, keyOnPlane=first)
            self.assertEqual(tuple(keyed[8, 5]), (0, 0, 0, 0))
            self.assertEqual(tuple(keyed[8, 25]), (180, 20, 0, 255))
            reverse = self.keyed(color=[180 / 255, 20 / 255, 0], threshold=.3, keyOnPlane=first)
            self.assertEqual(tuple(reverse[8, 5]), (32, 150, 80, 255))
            self.assertEqual(tuple(reverse[8, 25]), (0, 0, 0, 0))

    def test_zero_threshold_disables_key(self):
        self.assertTrue(np.all(self.keyed(color=[0, 0, 0], threshold=0)[..., 3] == 255))

    def test_reject_invalid_color_and_plane(self):
        for fields in (dict(color=[0, 1]), dict(color=[0, 1, 1.1]),
                       dict(color=[0, 0, 0], keyOnPlane=1)):
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                self.keyed(**fields)

    def test_matte_is_independent_of_source_alpha(self):
        plate = np.zeros((16, 32, 4), np.uint8)
        self.recipe["graph"] = [
            dict(id="source", op="layers", layers=[dict(source="image", asset="plate")]),
            dict(id="key", op="chroma-key", inputs=["source"], color=[0, 1, 0],
                 threshold=.3, keyOnPlane=True, smoothness=.5),
        ]
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build()
        self.assertEqual(self.render(n=3)[1], (0, 0, 0, 255))
