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

    def test_native_rim_and_camera_on_solid_inputs(self):
        self.build(replace=True)
        black = (0, 0, 0, 255)
        for width, height, count, samples in (
            # Exact half-pixel borders on both sides of the sheet.
            (256, 144, 6, [(1, 40, 1, 250), (1, 40, 142, 245),
                           (1, 200, 1, 250), (1, 200, 142, 0)]),
            # Decimal-second keys affect the moving gutters at 24 fps.
            (128, 72, 48, [(15, 80, 58, 68), (24, 79, 5, 148), (39, 125, 0, 5)]),
        ):
            with self.subTest(width=width, height=height):
                self.render(n=count, width=width, height=height, colors=(black, black))
                frames = np.fromfile(self.root / "ae-unit.rgba", np.uint8)
                frames = frames.reshape(count, height, width, 4)
                for frame, x, y, red in samples:
                    self.assertLessEqual(abs(int(frames[frame, y, x, 0]) - red), 2,
                                         (frame, x, y))
                self.assertTrue(np.all(frames[..., 3] == 255))

    def test_mask_scale_key_midpoint(self):
        self.build(replace=True)
        white = (255, 255, 255, 255)
        self.render(n=10, width=180, height=320, colors=(white, white))
        frames = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(10, 320, 180, 4)
        # The first 5 fps sample bisects the matte's scale curve.
        for x, y, expected in ((135, 98, [248, 195, 200]), (143, 101, [239, 187, 192])):
            np.testing.assert_allclose(frames[1, y, x, :3], expected, atol=2, rtol=0)

    def test_invalid_sheet(self):
        for options in (dict(inputs=["B"]), dict(frequency=1)):
            with self.subTest(options=options), self.assertRaises(ValueError):
                self.recipe["graph"] = [dict(id="sheet", op="comic-sheet", **options)]
                self.build(replace=True)
