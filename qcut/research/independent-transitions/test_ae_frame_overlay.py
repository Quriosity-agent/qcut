"""Subpixel paper overlays on opaque footage and shared transparent surfaces."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class FrameOverlayTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")
        self.motion = dict(width=1, height=1)
        self.plate = dict(id="plate", op="layers", layers=[
            dict(source="image", asset="test", crop="frame", motion=self.motion)
        ])
        self.overlay = dict(id="overlay", op="blend", inputs=["B", "plate"])

    def frame(self, *extra, width=4, height=2, color=None):
        self.recipe["graph"] = [self.plate, self.overlay, *extra]
        # The second column samples 1/4 of a white texel with alpha 6/255.
        strip = [[[0, 0, 0, 0], [6, 6, 6, 6]]] if color is None else [[color]]
        with patch("import_ae_media.media_frames", return_value=[np.array(strip, np.uint8)]):
            self.build(replace=True)
        self.render(width=width, height=height, n=5)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, height, width, 4)[2]

    def test_blend_precedes_quantization(self):
        # Green is 21.38 before storage. Rounding alpha first would give 21.84.
        self.assertEqual(tuple(self.frame()[0, 1]), (2, 21, 200, 255))

    def test_shared_plate_still_renders_as_a_separate_surface(self):
        keep = dict(id="keep", op="blend", inputs=["plate", "overlay"], opacity=0)
        self.assertEqual(tuple(self.frame(keep)[0, 1]), (2, 2, 2, 2))

    def test_partial_or_retimed_mix_preserves_intermediate(self):
        self.overlay["origin"] = .25
        self.assertEqual(tuple(self.frame()[0, 1]), (2, 22, 200, 255))
        self.overlay.update(origin=0, opacity=.75)
        self.assertEqual(tuple(self.frame()[0, 1]), (2, 21, 200, 255))

    def sequence(self, **first):
        paper = dict(source="image", asset="test", crop="stretch")
        self.plate["layers"] = [{**paper, "stop": .25, **first}, dict(paper, start=.25)]

    def test_exclusive_full_frame_images_keep_sampler_precision(self):
        self.sequence()
        self.assertEqual(tuple(self.frame()[0, 1]), (2, 21, 200, 255))
        keep = dict(id="keep", op="blend", inputs=["plate", "overlay"], opacity=0)
        self.assertEqual(tuple(self.frame(keep)[0, 1]), (2, 2, 2, 2))

    def test_overlapping_or_transformed_images_keep_separate_surface(self):
        for first in (dict(stop=.3), dict(scale=2), dict(motion={"scale": 1}),
                      dict(fade=[0, .2, 0, 1]), dict(crop="cover")):
            with self.subTest(first=first):
                self.sequence(**first)
                self.assertEqual(tuple(self.frame()[0, 1]), (2, 22, 200, 255))

    def test_placement_respects_the_frame_diagonal(self):
        self.motion.update(width=.5, panX=-.007812)
        image = self.frame(width=64, height=32, color=A)
        self.assertEqual(tuple(image[0, 46]), A)
        self.assertEqual(tuple(image[0, 47]), B)
