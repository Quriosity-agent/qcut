"""Two-sided fold geometry using synthetic source frames."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class PagePeelTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")
        self.peel = dict(id="peel", op="page-peel", inputs=["A", "B"], radius=.05,
                         path=[[0, 1, .33, 0, .67, 1] + [.8, 0] * 4])
        self.recipe["graph"] = [self.peel]

    def draw(self):
        self.build(replace=True)
        self.render(n=5, width=16, height=8)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 8, 16, 4)

    def test_exposed_area_cylinder_reflection_and_flat_sheet(self):
        frame = self.draw()[2]
        self.assertFalse(frame[:, :6].any())
        for x in (7, 10):
            self.assertTrue((frame[:, x] == B).all())
        self.assertTrue((frame[:, 14:] == A).all())

    def test_transparent_front_keeps_the_back(self):
        self.recipe["graph"].insert(0, dict(id="clear", op="layers"))
        self.peel["inputs"][1] = "clear"
        frame = self.draw()[2]
        self.assertTrue((frame[:, 7:] == A).all())

    def test_fold_path_holds_outside_its_interval(self):
        self.peel["path"] = [[.3, .7, .33, 0, .67, 1] + [.8, 0] * 2 + [2.5, 0] * 2]
        frames = self.draw()
        self.assertTrue((frames[1, :, 10] == B).all())
        self.assertFalse(frames[2, :, 10].any())
        self.assertFalse(frames[3].any())

    def test_thin_flap_edge_uses_local_padding_only_when_requested(self):
        # The last sample lands 4.5e-6 UV inside the flap, between the two padding rules.
        node = dict(id="flap", op="window", inputs=["B", "A"], pose=dict(cx=.4375045),
                    path=[[0, 1, .33, 0, .67, 1] + [.5, .5] * 4])
        self.recipe["graph"] = [node]
        for local, expected in ((False, B), (True, A)):
            node["localPadding"] = local
            self.build(replace=True)
            self.render(n=3, width=8, height=32)
            data = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 32, 8, 4)
            self.assertEqual(tuple(data[1, 1, 7]), expected)
        node["localPadding"] = 1
        with self.assertRaises(ValueError):
            self.build(replace=True)

    def test_rejects_invalid_geometry_and_extra_inputs(self):
        for extra in (dict(radius=0), dict(radius=2), dict(radius=float("nan")),
                      dict(path=[]), dict(inputs=["A", "B", "A"])):
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                self.recipe["graph"] = [dict(self.peel, **extra)]
                self.build()


if __name__ == "__main__":
    unittest.main()
