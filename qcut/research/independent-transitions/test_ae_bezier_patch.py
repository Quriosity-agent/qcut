"""Exercise bicubic controls and the optional fractal displacement record."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


def rectangle():
    return [
        [0, 0], [1/3, 0], [0, 1/3], [0, 1], [0, 2/3], [1/3, 1],
        [1, 0], [1, 1/3], [2/3, 0], [1, 1], [1, 2/3], [2/3, 1],
    ]


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class BezierPatchTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def frames(self, points, *, width=41, height=27, noise=None):
        graph = [dict(id="patch", op="bezier-patch", inputs=["B"], points=points)]
        if noise is not None:
            graph.append(dict(id="noise", op="turbulence", inputs=["patch"], **noise))
        graph.append(dict(id="mix", op="blend", inputs=["A", graph[-1]["id"]]))
        self.recipe["graph"] = graph
        self.build(replace=True)
        self.render(n=5, width=width, height=height)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, height, width, 4)

    def test_no_cracks_on_shared_edges_or_single_pixel_surfaces(self):
        for w, h in ((513, 385), (31, 31), (1, 1), (1, 33), (47, 1), (27, 41)):
            with self.subTest(size=(w, h)):
                frames = self.frames(rectangle(), width=w, height=h)
                self.assertTrue(np.all(frames[0] == A))
                self.assertTrue(np.all(frames[1:] == B))

    def test_folded_strip_preserves_last_triangle_and_partial_last_row(self):
        points = rectangle()
        points[2][1] = points[7][1] = 1.75
        points[4][1] = points[10][1] = -.75
        self.recipe["graph"] = [
            dict(id="source", op="layers", layers=[dict(source="image", asset="test")]),
            dict(id="fold", op="bezier-patch", inputs=["source"], points=points),
        ]
        width, height = 513, 385
        plate = np.full((height, width, 4), A, np.uint8)
        plate[:height // 4] = B
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build(replace=True)
        self.render(width=width, height=height, n=5)
        frames = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, height, width, 4)
        # Three folds cover the middle rows. The top quarter is drawn last.
        self.assertTrue(np.all(frames[1:4, 185:200] == B))
        self.assertTrue(np.all(frames[1:4, -1] == A))
        self.assertTrue(np.all(frames[1:4, :, :, 3] == 255))

    def test_transparent_outside_patch_and_collapsed_patch(self):
        points = rectangle()
        points[1][1] = points[8][1] = [[0, 0], [.5, .5], [1, 0]]
        frames = self.frames(points)
        self.assertEqual(tuple(frames[2, -1, 20]), A)
        self.assertEqual(tuple(frames[2, 0, 20]), B)
        self.assertEqual(tuple(frames[1, 19, 20]), B)
        self.assertEqual(tuple(frames[2, 19, 20]), A)
        self.assertEqual(tuple(frames[3, 19, 20]), B)
        self.assertTrue(np.all(self.frames([[.5, .5]] * 12)[1:4] == A))

    def test_multiscale_displacement_is_seekable(self):
        points = [[.5 * x + .25, y] for x, y in rectangle()]
        params = dict(amount=.2, quality=.5, pitch=2, mirror=True)
        first = self.frames(points, noise=params)
        params.update(complexity=4.5, pinEdges=True)
        second = self.frames(points, noise=params)
        self.assertTrue(np.any(first != second))
        self.assertTrue(np.all(second[1] == second[3]))
        self.assertTrue(np.all(second[2, :, 0] == A))

    def test_invalid_geometry_and_displacement(self):
        for points in ([], rectangle()[:-1], [[0]] * 12, [[10, 0]] * 12,
                       [[0, float("nan")]] * 12, [[[], 0]] * 12):
            with self.subTest(points=points), self.assertRaises(ValueError):
                self.frames(points)
        for fields in (dict(complexity=11), dict(complexity=.1), dict(pinEdges=1)):
            with self.subTest(noise=fields), self.assertRaises(ValueError):
                self.frames(rectangle(), noise=fields)
