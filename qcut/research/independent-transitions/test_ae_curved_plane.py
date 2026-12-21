"""Synthetic shape and alpha checks for curved layers."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class CurvedPlaneTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def image(self, bend, *, blur=0, bulge=None, w=65, h=65):
        graph = [dict(id="bow", op="arch", inputs=["B"], bend=bend, blur=blur)]
        if bulge is not None:
            graph.append(dict(id="lens", op="bulge", inputs=["bow"], **bulge))
        graph.append(dict(id="mix", op="blend", inputs=["A", graph[-1]["id"]]))
        self.recipe["graph"] = graph
        self.build(replace=True)
        self.render(n=5, width=w, height=h)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, h, w, 4)

    def test_opposite_bends_and_flat_midpoint(self):
        frames = self.image([[0, -1], [.5, 0], [1, 1]])
        self.assertTrue(np.all(frames[2] == B))
        self.assertEqual(tuple(frames[1, 0, 32]), A)
        self.assertEqual(tuple(frames[3, 0, 32]), B)
        self.assertEqual(tuple(frames[1, 0, 0]), B)
        np.testing.assert_array_equal(frames[1], frames[3, ::-1])

    def test_blur_spreads_alpha_and_bulge_keeps_corners(self):
        sharp = self.image(.75)[2]
        soft = self.image(.75, blur=125)[2]
        self.assertTrue(np.any((soft[:, :, 2] > 0) & (soft[:, :, 2] < B[2])))
        curved = self.image(.75, bulge=dict(height=.25, radius=.49))[2]
        self.assertTrue(np.any(curved != sharp))
        np.testing.assert_array_equal(curved[:, 0], sharp[:, 0])
        self.assertTrue(np.all(self.image(0, blur=200, w=1, h=1)[1:] == B))

    def test_bounds(self):
        for bend, fields in [
            (-1.1, {}), (1.1, {}), (0, dict(blur=-1)),
            (0, dict(bulge=dict(radius=0))), (0, dict(bulge=dict(height=2))),
        ]:
            with self.subTest(bend=bend, fields=fields), self.assertRaises(ValueError):
                self.image(bend, **fields)
