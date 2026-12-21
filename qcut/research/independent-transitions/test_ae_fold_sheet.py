"""Direction-driven sheet folds, curved silhouettes, and moving creases."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class FoldSheetTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")
        self.fold = dict(id="hinge", op="fold-sheet", inputs=["A", "B"], degrees=90,
                         path=[[0, 1, .33, 0, .66, 1, .5, .5, .5, .5, .5, .5, .5, .5]])

    def draw(self, *nodes):
        self.recipe["graph"] = list(nodes)
        self.build(replace=True)
        self.render(n=5, width=8, height=8)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 8, 8, 4)

    def test_collapsed_crease_and_reverse_material(self):
        frame = self.draw(self.fold)[2]
        self.assertFalse(frame[:, :4].any())
        self.assertEqual(frame[0, 4:].tolist(), [list(B)] * 4)
        solid = dict(self.fold, degrees=-90, material="solid", color=[10, 50, 90])
        row = self.draw(solid)[2, 0]
        self.assertEqual(row[:4].tolist(), [[10, 50, 90, 255]] * 4)
        self.assertFalse(row[4:].any())

    def test_curved_back_and_mask(self):
        back = dict(self.fold, side="back", radius=.2, bounds=[.25, .75])
        row = self.draw(back)[2, 3]
        self.assertFalse(row[:2].any())
        self.assertEqual(row[3:6].tolist(), [list(A)] * 3)
        self.assertFalse(row[6:].any())
        shadow = dict(back, side="front", material="shadow", radius=0)
        row = self.draw(shadow)[2, 3]
        self.assertEqual(row[4:6].tolist(), [[0, 0, 0, 255]] * 2)
        self.assertFalse(row[:4].any())
        self.assertFalse(row[6:].any())

    def test_motion_and_exclusive_stop(self):
        path = [[0, 1, .33, .33, .67, .67, 0, .5, 0, .5, 1, .5, 1, .5]]
        fold = dict(self.fold, path=path, side="back", stop=.75)
        frames = self.draw(fold)
        self.assertGreater(frames[1, ..., 3].sum(), frames[2, ..., 3].sum())
        self.assertFalse(frames[3].any())

    def test_filtered_shadow_and_sheet_warp(self):
        shadow = dict(self.fold, side="back", material="shadow", blur=110)
        frame = self.draw(shadow)[2]
        self.assertTrue(((frame[..., 3] > 0) & (frame[..., 3] < 255)).any())
        bend = dict(id="warp", op="sheet-bulge", inputs=["hinge"], bend=20)
        narrow = dict(self.fold, side="back", bounds=[.5, .75])
        source = self.draw(narrow)[2]
        warped = self.draw(narrow, bend)[2]
        self.assertGreater(warped[3, 6, 3], source[3, 6, 3])
        self.assertFalse(warped[:, :3].any())

    def test_invalid_fold(self):
        for key, value in (("radius", -1), ("side", "edge"), ("material", "film"),
                           ("bounds", [.7, .5]), ("bounds", [0, 2]), ("color", [0, 0, 256]),
                           ("quality", 2), ("blur", 201), ("path", []), ("useAlpha", 1)):
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.draw(dict(self.fold, **{key: value}))
