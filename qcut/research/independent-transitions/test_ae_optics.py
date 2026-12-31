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

    def test_pincushion_snaps_texels_before_filtering_edges(self):
        y, x = np.indices((29, 17))
        frame = np.full((29, 17, 4), 255, np.uint8)
        frame[:, :, :3] = np.stack([17 * x + 3 * y, 15 * y + 4 * x, 13 * x + 9 * y], -1) % 256
        self.recipe["graph"] = [dict(id="lens", op="pincushion-lens", fov=70)]
        self.build()
        output = self.render_frames(frame, frame, n=3)
        np.testing.assert_array_equal(output[0], frame)
        np.testing.assert_array_equal(output[2], frame)
        self.assertEqual(tuple(output[1, 17, 13]), (90, 60, 54, 255))
        self.assertEqual(tuple(output[1, 0, 3]), (97, 96, 108, 255))

    def test_displacement_snaps_after_the_horizontal_uv_offset(self):
        self.recipe["graph"] = [
            dict(id="field", op="layers", layers=[dict(source="image", asset="map")]),
            dict(id="shift", op="displace", inputs=["A", "field"], dx=-.015550934),
        ]
        field = np.full((1, 1, 4), (221, 221, 221, 255), np.uint8)
        with patch("import_ae_media.media_frames", return_value=[field]):
            self.build()
        frame = np.full((320, 180, 4), (0, 0, 0, 255), np.uint8)
        frame[:, 153, :3] = 255
        result = self.render_frames(frame, frame, n=3)
        # At column 150 the normalized offset lands exactly on the 13.5/256 tie.
        self.assertTrue((result[1, :, 150] == (14, 14, 14, 255)).all())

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
