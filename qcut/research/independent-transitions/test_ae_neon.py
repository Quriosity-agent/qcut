"""Check legacy neon passes on in-memory plates without transition media."""

import unittest
from unittest.mock import patch

from test_ae_media import A, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class NeonGraphTest(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def sample(self, plate, op, **params):
        h, w, _ = plate.shape
        self.recipe["graph"] = [
            dict(id="source", op="layers", layers=[dict(source="image", asset="plate")]),
            dict(id="result", op=op, inputs=["source"], **params),
        ]
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build(replace=True)
        self.render(width=w, height=h, n=3)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, h, w, 4)[1]

    def test_curves_respect_layer_opacity(self):
        plate = np.full((4, 8, 4), A, np.uint8)
        for opacity, expected in ((0, A), (.5, (197, 15, 0, 255)), (1, (214, 10, 0, 255))):
            result = self.sample(plate, "shadow-highlights", shadows=-.5,
                                 highlights=1, opacity=opacity)
            self.assertTrue((result == expected).all())

    def test_channel_halo_preserves_alpha_and_reflects_short_axes(self):
        plate = np.zeros((3, 128, 4), np.uint8)
        plate[:, :, 3] = 160
        plate[:, :16, 0] = 160
        result = self.sample(plate, "wide-channel-glow", threshold=.5)
        self.assertTrue((result[:, :, 3] == 160).all())
        self.assertTrue((result[:, :, 1:3] == 0).all())
        self.assertTrue((result[:, :16, 0] == 160).all())
        self.assertGreater(result[1, 16, 0], result[1, 32, 0])
        self.assertEqual(result[1, 66, 0], 0)
        self.assertTrue((result[0] == result[1]).all())

    def test_gamma_blur_stays_horizontal(self):
        plate = np.zeros((64, 128, 4), np.uint8)
        plate[:, :, 3] = 255
        plate[32, :64, 1] = 255
        result = self.sample(plate, "gamma-blur", amount=60)
        self.assertEqual(result[31, 63, 1], 0)
        self.assertEqual(result[33, 63, 1], 0)
        self.assertGreater(result[32, 64, 1], 128)
        self.assertEqual(result[32, 72, 1], 0)

    def test_invalid_graph_parameters(self):
        plate = np.zeros((4, 4, 4), np.uint8)
        for op, params in (("wide-channel-glow", {"threshold": -1}), ("gamma-blur", {"amount": 257}),
                           ("shadow-highlights", {"shadows": -2}),
                           ("shadow-highlights", {"opacity": 1.01}),
                           ("shadow-highlights", {"highlights": float("nan")})):
            with self.subTest(op=op, params=params), self.assertRaises(ValueError):
                self.sample(plate, op, **params)


if __name__ == "__main__":
    unittest.main()
