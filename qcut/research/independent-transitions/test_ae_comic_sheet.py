"""Two animated source mattes and the six-panel comic sheet."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ComicSheetTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")
        self.recipe.update(seconds=2, graph=[dict(id="paper", op="comic-sheet", inputs=["A", "B"])])

    def sequence(self, w, h):
        self.build(replace=True)
        self.render(n=31, width=w, height=h)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(31, h, w, 4)

    def test_paper_border_and_halftone_colors(self):
        frames = self.sequence(192, 108)
        np.testing.assert_array_equal(frames[0, 0, 0], A)
        np.testing.assert_array_equal(frames[-1, 0, 0], B)
        self.assertTrue(np.all(frames[..., 3] == 255))
        self.assertTrue(np.all(frames[5, 0, 0] == 255))
        self.assertTrue(np.any(np.all(frames[5, :, :, :3] == [27, 124, 255], axis=-1)))
        self.assertTrue(np.any(np.all(frames[5, :, :, :3] == [255, 56, 75], axis=-1)))

    def test_portrait_and_odd_dimensions(self):
        frames = self.sequence(97, 161)
        self.assertTrue(np.array_equal(frames[1, 80, 48], A))
        self.assertTrue(np.array_equal(frames[-2, 80, 48], B))
        self.assertFalse(np.array_equal(frames[9], frames[16]))

    def test_invalid_sheet(self):
        for options in (dict(inputs=["B"]), dict(frequency=1)):
            with self.subTest(options=options), self.assertRaises(ValueError):
                self.recipe["graph"] = [dict(id="sheet", op="comic-sheet", **options)]
                self.build(replace=True)
