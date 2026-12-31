"""Synthetic checks for animated shutter, moving optics and displacement fields."""

import unittest

from test_ae_media import A, B, MediaFixture, np

PATH = [[0, 1, .25, .1, .75, .9, .8, .9, .7, .75, .6, .5, .5, .5]]


class RingOpticsTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def test_moving_lens_and_prism_preserve_constant_inputs(self):
        self.recipe["graph"] = [
            dict(id="shutter", op="stretch-shutter", scaleX=[[0, 1], [1, 1.5]],
                 aperture=[[0, 0], [.5, .6], [1, 0]], stop=.5),
            dict(id="join", op="blend", inputs=["shutter", "B"], start=.5),
            dict(id="lens", op="moving-lens", path=PATH, fov=120, inputs=["join"]),
            dict(id="prism", op="ring-prism", scale=1.5, amount=1, inputs=["lens"]),
            dict(id="zoom", op="moving-zoom", amount=.25, path=PATH, inputs=["prism"]),
        ]
        self.build()
        for width, height in ((1, 1), (9, 15), (16, 9)):
            self.assertEqual(self.render(width=width, height=height), [A] * 4 + [B] * 5)

    def render_ramp(self, **node):
        y, x = np.indices((25, 41), dtype=np.uint8)
        ramp = np.stack((6 * x, 10 * y, 6 * x, np.full_like(x, 255)), axis=-1)
        self.recipe["graph"] = [dict(id="optic", inputs=["A"], **node)]
        self.build(replace=True)
        return self.render_frames(ramp, np.full_like(ramp, B))

    @unittest.skipIf(np is None, "Requires Pillow and NumPy")
    def test_off_center_motion_on_coordinate_ramp(self):
        for node, early, late in (
            (dict(op="moving-lens", path=PATH, fov=120), (122, 34), (74, 76)),
            (dict(op="moving-zoom", path=PATH, amount=.75), (86, 36), (64, 69)),
        ):
            with self.subTest(op=node["op"]):
                frames = self.render_ramp(**node)
                np.testing.assert_allclose(frames[[1, 7], 4, 4, :2], [early, late], atol=2)
                np.testing.assert_allclose(frames[4, 20, 36, :2], [195, 152], atol=2)

    @unittest.skipIf(np is None, "Requires Pillow and NumPy")
    def test_prism_separates_red_and_blue_on_opposite_sides_of_center(self):
        frames = self.render_ramp(op="ring-prism", scale=1.5, amount=1)
        frame = frames[4]
        np.testing.assert_array_equal(frame[12, 20], frames[0, 12, 20])
        np.testing.assert_allclose(frame[[4, 20], [4, 36], :3],
                                   [[51, 52, 28], [189, 188, 212]], atol=2)

    @unittest.skipIf(np is None, "Requires NumPy")
    def test_prism_red_boundary_matches_gpu_at_one_third(self):
        # At (56, 8), these scales select 30, 33, 36, 63, 66 and 69 intervals.
        for scale, edge, red in ((1.39, 51, 54), (1.43, 51, 37), (1.47, 50, 78),
                                 (1.83, 48, 35), (1.87, 48, 32), (1.91, 48, 13)):
            with self.subTest(scale=scale):
                step = np.zeros((17, 61, 4), np.uint8)
                step[..., 3] = 255
                step[:, edge:, 0] = 255
                self.recipe["graph"] = [dict(id="ring", op="ring-prism", scale=scale, amount=1)]
                self.build(replace=True)
                frames = self.render_frames(step, step, n=3)
                self.assertAlmostEqual(int(frames[1, 8, 56, 0]), red, delta=1)

    @unittest.skipIf(np is None, "Requires Pillow and NumPy")
    def test_rotated_wave_displaces_only_near_the_field_edge(self):
        from PIL import Image

        field = Image.new("L", (300, 533), 0)
        field.paste(255, (135, 0, 300, 533))
        field.save(self.seq / "field_0.png")
        frames = self.render_ramp(op="ring-wave", amount=1.4,
                                  layers=[dict(source="image", asset="test")])
        shift = frames[0, ..., 0].astype(int) - frames[4, ..., 0]
        self.assertGreater(shift[4, 22], 50)
        self.assertGreater(shift[20, 17], 45)
        self.assertLess(abs(shift[4, 17]), 12)
        self.assertLess(abs(shift[20, 22]), 12)
        np.testing.assert_array_equal(frames[4, :, [4, 36]], frames[0, :, [4, 36]])

    @unittest.skipIf(np is None, "Requires Pillow and NumPy")
    def test_empty_displacement_field(self):
        from PIL import Image

        Image.new("RGBA", (3, 7), (0, 0, 0, 255)).save(self.seq / "field_0.png")
        self.recipe["graph"] = [
            dict(id="ring", op="ring-wave", inputs=["B"], amount=1.4,
                 layers=[dict(source="image", asset="test")]),
        ]
        self.build()
        for width, height in ((1, 1), (13, 9), (9, 13)):
            self.assertEqual(self.render(width=width, height=height), [A] + [B] * 8)

    def test_reject_invalid_moving_optics(self):
        for node in [
            dict(op="moving-lens", path=PATH, fov=151),
            dict(op="moving-zoom", path=[], amount=.2),
            dict(op="ring-wave", layers=[]),
            dict(op="ring-prism", scale=.5, amount=1),
            dict(op="stretch-shutter", aperture=[[0, 0], [1, 1.1]]),
        ]:
            self.recipe["graph"] = [dict(id="bad", **node)]
            with self.subTest(node=node), self.assertRaises(ValueError):
                self.build()


if __name__ == "__main__":
    unittest.main()
