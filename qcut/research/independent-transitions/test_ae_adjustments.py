"""Boundary and sampling regressions for timed composition passes."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class AdjustmentTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def frames(self, *nodes, plate=None, width=24, height=16):
        self.recipe["graph"] = list(nodes)
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build(replace=True)
        self.render(width=width, height=height, n=9)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(9, height, width, 4)

    def test_exposure_at_exact_adjustment_stop(self):
        node = dict(id="adjust", op="adjustment-exposure", amount=-2.2, start=.25, stop=.5)
        p = self.frames(node)
        self.assertTupleEqual(tuple(p[1, 0, 0]), A)
        self.assertTupleEqual(tuple(p[2, 0, 0]), (90, 10, 0, 255))
        self.assertTupleEqual(tuple(p[4, 0, 0]), B)
        self.assertTupleEqual(tuple(p[5, 0, 0]), A)
        node["op"] = "exposure"
        self.assertTupleEqual(tuple(self.frames(node)[4, 0, 0]), A)

    def test_backing_composites_raw_alpha_once(self):
        node = dict(id="adjust", op="adjustment-exposure", stop=.5)
        with patch("test_ae_media.A", (64, 0, 0, 128)), patch("test_ae_media.B", (0, 0, 64, 128)):
            self.assertTupleEqual(tuple(self.frames(node)[4, 0, 0]), (48, 0, 64, 224))

    def test_pulse_uses_local_time_and_preserves_alpha(self):
        node = dict(id="pulse", op="flicker", amplitude=.5, frequency=1, seed=0, origin=.5)
        p = self.frames(node)
        self.assertTupleEqual(tuple(p[4, 0, 0]), (198, 22, 0, 255))
        self.assertTrue(np.all(p[..., 3] == 255))
        self.assertFalse(np.array_equal(p[3], p[4]))
        node["amplitude"] = 0
        self.assertTrue(np.all(self.frames(node)[1:-1] == A))

    def test_vertical_and_horizontal_dither(self):
        plate = np.zeros((32, 32, 4), np.uint8)
        plate[14:18] = A
        image = dict(id="img", op="layers", layers=[dict(source="image", asset="test")])
        blur = dict(id="soft", op="axis-blur", inputs=["img"], dither=.3, amount=100)
        vertical = self.frames(image, blur, plate=plate, width=32, height=32)
        blur["vertical"] = False
        horizontal = self.frames(image, blur, plate=plate, width=32, height=32)
        self.assertGreater(vertical[4, 12, 16, 3], horizontal[4, 12, 16, 3])
        blur["strength"] = 0
        np.testing.assert_array_equal(plate, self.frames(image, blur, plate=plate, width=32, height=32)[4])
        self.frames(image, blur | {"strength": 1}, plate=plate, width=1, height=1)

    def test_dither_uses_a_distinct_phase_and_direction_per_axis(self):
        stripe = np.zeros((64, 64, 4), np.uint8)
        stripe[30:34] = 255
        for vertical, expected in [(True, [128, 127, 125, 125]), (False, [129, 130, 131, 130])]:
            with self.subTest(vertical=vertical):
                self.recipe["graph"] = [dict(id="soft", op="axis-blur", inputs=["B"],
                                             vertical=vertical, dither=.5, amount=100, quality=.25)]
                self.build(replace=True)
                plate = stripe if vertical else stripe.transpose(1, 0, 2)
                frames = self.render_frames(plate, plate, n=5)
                edge = frames[2, 28, :4, 0] if vertical else frames[2, :4, 28, 0]
                np.testing.assert_allclose(edge, expected, atol=1)
                np.testing.assert_array_equal(frames[1], frames[3])

    def test_canvas_relative_to_height(self):
        motion = dict(width=.5, height=.5, panX=.25)
        layer = dict(source="image", asset="plate+.png", crop="canvas", motion=motion)
        node = dict(id="canvas", op="layers", layers=[layer])
        plate = np.full((3, 5, 4), A, np.uint8)
        for width in (16, 32):
            p = self.frames(node, plate=plate, width=width)
            expected = np.zeros((16, width, 4), np.uint8)
            expected[4:12, width // 2:width // 2 + 8] = A
            np.testing.assert_array_equal(expected, p[4])

    def test_invalid_bounds(self):
        for op, args in (("axis-blur", dict(vertical=1)), ("axis-blur", dict(dither=2)),
                         ("axis-blur", dict(amount=201)), ("flicker", dict(seed=-1)),
                         ("flicker", dict(frequency=101)), ("flicker", dict(amplitude=2)),
                         ("layers", dict(layers=[dict(source="image", asset="test", crop="canvas",
                                                     motion=dict(width=0, height=1))]))):
            with self.subTest(op=op, args=args), self.assertRaises(ValueError):
                self.frames(dict(id="pass", op=op, **args))
