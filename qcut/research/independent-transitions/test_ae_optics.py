"""Generated-plate checks for centered lenses, channel shake and soft light."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class OpticsTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def apply(self, op, **fields):
        self.recipe["graph"] = [dict(id="result", op=op, **fields)]
        self.build(replace=True)
        first = self.render(width=17, height=17, n=5)[2]
        middle = (self.root / "ae-unit.rgba").read_bytes()
        offset = (2 * 17 * 17 + 8 * 17 + 8) * 4
        return first, tuple(middle[offset:offset + 4])

    def test_lens_center_and_transparent_edges(self):
        for op, params in (("converging-lens", {"convergence": 25, "radius": 60}),
                           ("barrel-lens", {"fov": 97})):
            with self.subTest(op=op):
                self.assertEqual(self.apply(op, inputs=["B"], **params), ((0, 0, 0, 0), B))
        self.assertEqual(self.apply("converging-lens", radius=143), (A, A))
        self.assertEqual(self.apply("barrel-lens", fov=0), (A, A))

    def test_channel_shake_mirrors_each_sample(self):
        self.assertEqual(self.apply("channel-shake", amplitude=8, redScale=4), (A, A))
        delta = np.zeros((17, 17, 4), dtype=np.uint8)
        delta[:, :, 0] = np.arange(17) * 15
        delta[:, :, 1] = delta[:, :, 0]
        delta[:, :, 3] = 255
        self.recipe["graph"] = [
            dict(id="ramp", op="layers", layers=[dict(source="image", asset="ramp")]),
            dict(id="result", op="channel-shake", amplitude=1, frequency=0,
                 redScale=2, inputs=["ramp"]),
        ]
        with patch("import_ae_media.media_frames", return_value=[delta]):
            self.build(replace=True)
        pixels = self.render(width=17, height=17, n=5)
        self.assertEqual(pixels[2], (31, 15, 0, 255))

    def test_soft_light_shadow_and_highlight(self):
        self.assertEqual(self.apply("blend", mode="soft-light")[0], (127, 4, 0, 255))
        self.assertEqual(self.apply("blend", mode="soft-light", opacity=0)[0], A)
        with patch("test_ae_media.B", (255, 255, 255, 255)):
            self.assertEqual(self.apply("blend", mode="soft-light")[0], (214, 63, 0, 255))

    def test_invalid_optical_parameters(self):
        for op, params in (("barrel-lens", {"fov": 180}),
                           ("converging-lens", {"radius": 0}),
                           ("channel-shake", {"frequency": -1}),
                           ("channel-shake", {"inputs": ["A", "B"]})):
            with self.subTest(op=op, params=params), self.assertRaises(ValueError):
                self.apply(op, **params)
