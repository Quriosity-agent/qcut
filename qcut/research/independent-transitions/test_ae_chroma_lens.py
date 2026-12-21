"""Independent passes used in the water overlap graph."""

import unittest
from unittest.mock import patch

from test_ae_media import A, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ChromaLensTests(MediaFixture):
    def effect(self, op, image=None, **fields):
        nodes = []
        if image is not None:
            nodes.append(dict(id="plate", op="layers", layers=[dict(source="image", asset="ramp")]))
        source = "A" if image is None else "plate"
        nodes.append(dict(id="effect", op=op, inputs=[source], **fields))
        self.recipe.pop("base", None)
        self.recipe.pop("layers", None)
        self.recipe["graph"] = nodes
        with patch("import_ae_media.media_frames", return_value=[image]):
            self.build(replace=True)
        h, w = (1, 3) if image is None else image.shape[:2]
        self.render(n=3, width=w, height=h)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, h, w, 4)[1]

    def test_flat_fields_and_one_pixel_axes(self):
        for op in ("harmonic-shake", "chroma-lens"):
            self.assertTrue((self.effect(op, amount=1) == A).all())
        self.assertEqual(tuple(self.effect("graded-tone", amount=1)[0, 0]), (66, 66, 66, 255))

    def test_ramp_dispersion_and_vertical_shake_direction(self):
        ramp = np.full((64, 64, 4), 255, np.uint8)
        ramp[:, :, :3] = np.arange(64)[None, :, None] * 4
        np.testing.assert_array_equal(self.effect("chroma-lens", ramp, amount=0), ramp)
        color = self.effect("chroma-lens", ramp, amount=1)[32, 32]
        self.assertLess(color[0], color[1])
        self.assertLess(color[1], color[2])
        ramp[:, :, 1] = ramp[:, :, 0].T.copy()
        x, y = self.effect("harmonic-shake", ramp, amount=1)[32, 32, :2]
        self.assertGreater(x, 128)
        self.assertLess(y, 128)

    def test_glow_animates_radius(self):
        dot = np.zeros((64, 64, 4), np.uint8)
        dot[:, :, 3] = 255
        dot[24:40, 24:40, :3] = 255
        animated = self.effect("animated-glow", dot, amount=1, radius=[[0, 100, "hold"], [.4, 300, "hold"], [1, 500]])
        fixed = self.effect("animated-glow", dot, amount=1, radius=300)
        np.testing.assert_array_equal(animated, fixed)
        self.assertTrue((animated != dot).any())

    def test_rejects_invalid_ranges(self):
        for op, params in (("harmonic-shake", dict(amount=-.1)), ("chroma-lens", dict(amount=2)),
                           ("graded-tone", dict(amount=-1)), ("animated-glow", dict(radius=2001))):
            with self.subTest(op=op), self.assertRaises(ValueError):
                self.effect(op, **params)


if __name__ == "__main__":
    unittest.main()
