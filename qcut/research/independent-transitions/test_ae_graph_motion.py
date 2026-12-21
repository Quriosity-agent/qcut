"""Exercise temporal plate transforms with generated colors and alpha edges."""

import unittest

from test_ae_media import B, MediaFixture, np


@unittest.skipUnless(np is not None, "numpy and Pillow required")
class GraphMotionTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")
        self.slide = dict(id="slide", op="shutter-x", inputs=["B"])
        self.recipe["graph"] = [self.slide]

    def render_slide(self):
        self.build(replace=True)
        self.render(width=32, height=8, n=5)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 8, 32, 4)

    def test_offset_clipping_and_pose_hold(self):
        pose = [[0, .25, "hold"], [.5, .5]]
        self.slide.update(position=pose, previous=pose)
        data = self.render_slide()
        np.testing.assert_array_equal(data[1, :, 24:], 0)
        self.assertTrue((data[1, :, :24] == B).all())
        self.assertTrue((data[2:-1] == B).all())

    def test_shutter_interval_from_previous_pose(self):
        self.slide.update(position=.5, previous=0, center=-.5, aperture=.5)
        data = self.render_slide()
        self.assertTrue((data[1, :, :24] == B).all())
        self.assertTrue((data[1, :, 24:, 3] < 255).all())
        self.assertTrue((data[1, :, 24:, 3] > 0).all())
        self.slide.update(center=0, aperture=0)
        self.assertTrue((self.render_slide()[1:-1] == B).all())

    def test_centered_zoom_crosses_alpha_edge(self):
        self.slide.update(position=.25, previous=.25)
        self.recipe["graph"].append(dict(id="zoom", op="zoom-blur", inputs=["slide"],
                                         amount=[[0, 0, "hold"], [.5, 1]]))
        data = self.render_slide()
        np.testing.assert_array_equal(data[1, :, 24:], 0)
        self.assertTrue((data[2, :, :23] == B).all())
        self.assertTrue((data[2, :, 25:, 3] > 0).all())
        self.assertTrue((data[2, :, 25:, 3] < 255).all())

    def test_bounds(self):
        for field, value in (("samples", [1, 2]), ("samples", [2, 257]), ("samples", [5, 4]),
                             ("samples", [2, 2.5]), ("center", -2), ("aperture", 2.5),
                             ("inputs", ["A", "B"]), ("previous", float("nan"))):
            self.recipe["graph"] = [dict(self.slide, **{field: value})]
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                self.build(replace=True)
        self.recipe["graph"] = [dict(id="zoom", op="zoom-blur", amount=-1)]
        with self.assertRaises(ValueError):
            self.build(replace=True)
