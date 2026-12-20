"""Exercise layer placement and spatial interpolation with synthetic textures."""

import unittest
from unittest.mock import patch

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class PlateLayoutTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def render_plate(self, plate, size, *ops, **options):
        layer = dict(source="image", asset="test", **options)
        self.recipe["graph"] = [dict(id="art", op="layers", layers=[layer]), *ops]
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build(replace=True)
        w, h = size
        self.render(n=5, width=w, height=h)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, h, w, 4)[2]

    def test_horizontal_flip_preserves_center_and_opacity(self):
        plate = np.zeros((3, 5, 4), np.uint8)
        plate[:, :, 3] = (8, 31, 82, 126, 255)
        plate[:, :, 0] = (7, 16, 32, 63, 120)
        flip = dict(id="mirror", op="flip-x", inputs=["art"])
        np.testing.assert_array_equal(self.render_plate(plate, (5, 3), flip), plate[:, ::-1])
        with self.assertRaises(ValueError):
            self.render_plate(plate, (5, 3), dict(flip, inputs=["art", "A"]))

    def test_fit_top_with_reflected_borders(self):
        plate = np.zeros((4, 4, 4), np.uint8)
        plate[..., 3] = 255
        plate[:, :, 0] = np.arange(4) * 40
        plate[:, :, 1] = np.arange(4)[:, None] * 40
        for shape, axis in (((4, 8), 0), ((8, 4), 1)):
            with self.subTest(shape=shape):
                pixels = self.render_plate(plate, shape, crop="fit-top", wide={"mirror": True})
                pad = [(0, 4), (0, 0), (0, 0)] if axis == 0 else [(0, 0), (2, 2), (0, 0)]
                np.testing.assert_array_equal(pixels, np.pad(plate, pad, mode="symmetric"))

    def test_parent_offset_and_path_share_one_transform(self):
        plate = np.full((8, 8, 4), 255, np.uint8)
        path = [[0, 1, .33, .33, .67, .67, .25, .25, .25, .25, .75, .25, .75, .25]]
        pose = dict(cy=.75, height=.25, width=.25)
        clear = dict(id="clear", op="layers")
        card = dict(id="card", op="window", inputs=["clear", "art"], path=path, pose=pose)
        pixels = self.render_plate(plate, (8, 8), clear, card)
        np.testing.assert_array_equal(pixels[3:5, 3:5], 255)
        self.assertEqual(np.count_nonzero(pixels[..., 3]), 4)
        path.append([1.1, 2, *path[0][2:]])
        with self.assertRaises(ValueError):
            self.render_plate(plate, (8, 8), clear, card)

    def test_asset_free_pack_never_accesses_a_package(self):
        from import_ae_media import compile_pack

        self.recipe["graph"] = [dict(id="invert", op="negative")]
        with patch("import_ae_media.media_path", side_effect=AssertionError):
            pack = compile_pack(self.recipe, None, self.root)
            self.assertEqual(self.render(n=3)[1], (75, 235, 255, 255))
            original = pack.read_bytes()
            self.recipe["graph"] = [dict(id="image", op="layers", layers=[
                dict(source="image", asset="private.mp4", clock="video")
            ])]
            with self.assertRaisesRegex(ValueError, "needs local media"):
                compile_pack(self.recipe, None, self.root, replace=True)
            self.assertEqual(pack.read_bytes(), original)
