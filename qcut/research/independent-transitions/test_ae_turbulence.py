"""Synthetic regressions for animated plate placement and displacement fields."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class AnimatedPlateTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def frames(self, *graph, plate=None, width=37, height=23):
        self.recipe["graph"] = list(graph)
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build(replace=True)
        self.render(width=width, height=height, n=7)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(7, height, width, 4)

    def test_mirrored_turbulence_is_deterministic_and_evolves(self):
        plate = np.full((23, 37, 4), A, np.uint8)
        plate[:, 18:] = B
        source = dict(id="image", op="layers", layers=[dict(source="image", asset="test")])
        wave = dict(id="wave", op="turbulence", inputs=["image"], pitch=2, quality=.25,
                    evolution=[[0, 0], [1, 360]], amount=.7, mirror=True)
        pixels = self.frames(source, wave, plate=plate)
        self.assertTrue(np.all(pixels[..., 3] == 255))
        self.assertFalse(np.array_equal(pixels[2], pixels[3]))
        np.testing.assert_array_equal(pixels, self.frames(source, wave, plate=plate))
        wave["amount"] = 0
        np.testing.assert_array_equal(plate, self.frames(source, wave, plate=plate)[3])

    def test_clear_border_and_small_plane(self):
        wave = dict(id="wave", op="turbulence", amount=1, quality=.5)
        self.assertTrue(np.any(self.frames(wave)[3, :, :, 3] == 0))
        wave.update(mirror=True, quality=.25)
        self.assertEqual(tuple(self.frames(wave, width=1, height=1)[3, 0, 0]), A)

    def test_saturation_track_preserves_alpha(self):
        node = dict(id="sat", op="saturation", amount=[[0, 0, "hold"], [.5, -1]])
        pixels = self.frames(node)
        self.assertEqual(tuple(pixels[1, 0, 0]), A)
        self.assertEqual(tuple(pixels[4, 0, 0]), (52, 52, 52, 255))

    def test_pan_is_measured_in_output_fractions(self):
        plate = np.full((8, 8, 4), B, np.uint8)
        motion = dict(panX=[[0, 0], [1, .5]], panY=.25)
        layer = dict(source="image", asset="test", motion=motion)
        source = dict(id="image", op="layers", base="A", layers=[layer])
        middle = self.frames(source, plate=plate, width=8, height=8)[3]
        self.assertEqual(tuple(middle[1, 2]), A)
        self.assertEqual(tuple(middle[2, 1]), A)
        self.assertEqual(tuple(middle[2, 2]), B)
        motion["clamp"] = True
        self.assertEqual(tuple(self.frames(source, plate=plate)[3, 0, 0]), B)

    def test_reject_invalid_parameters(self):
        for values in (dict(quality=0), dict(pitch=.9), dict(mirror=1), dict(amount=2),
                       dict(evolution=float("inf"))):
            with self.subTest(values=values), self.assertRaises(ValueError):
                self.frames(dict(id="wave", op="turbulence", **values))
        for motion in (dict(panX=17), dict(panY=-20), dict(clamp="off")):
            layer = dict(source="image", asset="test", motion=motion)
            with self.subTest(motion=motion), self.assertRaises(ValueError):
                self.frames(dict(id="image", op="layers", layers=[layer]))
