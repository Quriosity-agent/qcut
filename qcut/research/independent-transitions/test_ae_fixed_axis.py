"""Deterministic full-size directional sampling and aspect-selected masks."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class FixedAxisTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")
        self.slide = dict(id="slide", op="fixed-slide", inputs=["B"], center=-1,
                          aperture=1, previous=.5, position=1, samples=4)

    def draw(self, *graph, w=48, h=48):
        self.recipe["graph"] = list(graph)
        self.build(replace=True)
        self.render(n=5, width=w, height=h)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, h, w, 4)

    def test_uniform_exposures_clip_without_renormalizing(self):
        horizontal = self.draw(self.slide)
        vertical = self.draw(dict(self.slide, vertical=True))
        np.testing.assert_array_equal(horizontal, vertical.swapaxes(1, 2))
        self.assertTrue((horizontal[0] == A).all())
        self.assertTrue((horizontal[-1] == B).all())
        for start, end, weight in [(0, 8, .25), (8, 16, .5), (16, 24, .75), (24, 48, 1)]:
            expected = np.rint(np.array(B) * weight)
            self.assertTrue((horizontal[1:-1, :, start:end] == expected).all())

    def test_integer_tap_count_and_straight_alpha(self):
        step = dict(self.slide, previous=1, position=1)
        blur = dict(id="blur", op="stepped-blur", inputs=["slide"], amount=8, step=15)
        horizontal = self.draw(step, blur)
        vertical = self.draw(dict(step, vertical=True), dict(blur, vertical=True))
        np.testing.assert_array_equal(horizontal, vertical.swapaxes(1, 2))
        np.testing.assert_array_equal(horizontal, self.draw(step, dict(blur, amount=8.9)))
        np.testing.assert_array_equal(self.draw(step), self.draw(step, dict(blur, amount=.99)))
        self.assertTrue(0 < horizontal[2, 0, 23, 3] < 128)
        self.assertTrue(128 < horizontal[2, 0, 24, 3] < 255)
        mix = dict(id="over", op="straight-mix", inputs=["A", "slide"])
        result = self.draw(self.slide, mix)
        self.assertTrue((result[1:-1, :, :8] == (135, 20, 50, 255)).all())

    def test_disjoint_variants_use_one_active_texture(self):
        layers = [dict(source="image", asset=f"plate{i}", minAspect=i / 8, maxAspect=(i + 1) / 8)
                  for i in range(17)]
        plate = dict(id="art", op="layers", layers=layers[:8])
        rest = dict(id="others", op="layers", layers=layers[8:16])
        mix = dict(id="mix", op="straight-mix", inputs=["art", "others"])
        with patch("import_ae_media.media_frames", return_value=[np.full((3, 3, 4), 255, np.uint8)]):
            self.assertTrue((self.draw(plate, rest, mix, w=15, h=8)[2] == 255).all())
            with self.assertRaises(ValueError):
                self.draw(plate, dict(rest, layers=layers[8:]), mix)
            overlapping = [dict(p, minAspect=0, maxAspect=2) for p in layers[:7]]
            six = self.draw(dict(plate, layers=overlapping[:6]), w=15, h=8)
            self.assertTrue((six[2] == 255).all())
            with self.assertRaises(ValueError):
                self.draw(dict(plate, layers=overlapping), w=15, h=8)

    def test_sampling_bounds(self):
        for node, key, value in [
            (self.slide, "samples", 1), (self.slide, "samples", 257),
            (self.slide, "samples", 2.5), (self.slide, "vertical", 1),
            (self.slide, "center", float("inf")), (self.slide, "inputs", ["A", "B"]),
            (dict(id="blur", op="stepped-blur"), "step", -1),
            (dict(id="blur", op="stepped-blur"), "amount", 257),
            (dict(id="mix", op="straight-mix"), "inputs", ["A"]),
        ]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                self.recipe["graph"] = [dict(node, **{key: value})]
                self.build(replace=True)
