"""Full-resolution blur, opposing bow edges and direct water plate timing."""

import unittest
from unittest.mock import patch

from test_ae_media import A, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ShimmerTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")

    def surface(self, image, *effects):
        height, width = image.shape[:2]
        self.recipe["graph"] = [
            dict(id="plate", op="layers", layers=[dict(source="image", asset="test")]),
            *effects,
        ]
        with patch("import_ae_media.media_frames", return_value=[image]):
            self.build(replace=True)
        self.render(width=width, height=height, n=5)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, height, width, 4)

    def test_legacy_gaussian_preserves_detail_before_first_tap(self):
        image = np.full((21, 31, 4), (0, 0, 0, 255), np.uint8)
        image[10, 15] = (255, 255, 255, 255)
        frames = self.surface(image, dict(id="blur", op="legacy-gaussian", inputs=["plate"],
                                         amount=[[0, .99, "hold"], [.5, 100]]))
        np.testing.assert_array_equal(frames[1], image)
        self.assertGreater(frames[2, 10, 15, 0], 70)
        self.assertLess(frames[2, 10, 15, 0], 220)
        self.assertGreater(frames[2, 9, 15, 0], 0)
        self.assertEqual(frames[2, 9, 15, 0], frames[2, 11, 15, 0])
        self.assertTrue(np.all(frames[2, :, :, 3] == 255))

    def test_bow_insets_both_axes_before_the_curve(self):
        # One-pixel stripes expose subpixel drift at the four corners of the bowed quad.
        for height, width, bend, reverse, expected in (
            (144, 256, .2839872, False, [(251, 250), (62, 100), (252, 4), (63, 155)]),
            (180, 320, .019401813, True, [(174, 239), (8, 250), (175, 15), (9, 5)]),
            (320, 180, .019401813, True, [(243, 235), (5, 246), (243, 19), (5, 9)]),
        ):
            with self.subTest(size=(width, height), reverse=reverse):
                image = np.full((height, width, 4), (0, 0, 0, 255), np.uint8)
                image[:, 1::2, 0] = 255
                image[1::2, :, 1] = 255
                effect = dict(id="bow", op="edge-bow", inputs=["plate"], bend=bend, reverse=reverse)
                frame = self.surface(image, effect)[2]
                corners = frame[[1, 1, -2, -2], [1, -2, 1, -2], :2]
                np.testing.assert_allclose(corners, expected, atol=1)

    def test_opposite_edge_bows_reflect(self):
        image = np.full((31, 41, 4), A, np.uint8)
        image[:, :, 1] = np.arange(41) * 6
        effect = dict(id="bow", op="edge-bow", inputs=["plate"], bend=.3)
        front = self.surface(image, effect)[2]
        reverse = self.surface(image[:, ::-1].copy(), dict(effect, reverse=True))[2]
        np.testing.assert_allclose(front, reverse[:, ::-1], atol=1)
        self.assertLess(front[15, 35, 1], image[15, 35, 1])

    def test_uniform_field_preserves_geometry_and_adds_highlights(self):
        for width, height in [(1, 1), (17, 13), (32, 16)]:
            with self.subTest(size=(width, height)):
                mask = np.full((height, width, 4), (85, 85, 85, 255), np.uint8)
                frames = self.surface(mask, dict(id="water", op="glint", inputs=["A", "plate", "plate"], amount=5))
                self.assertTrue(np.all(frames[1:-1] == (198, 40, 20, 255)))

    def test_direct_floor_clock_and_feature_directory(self):
        plates = [np.full((3, 3, 4), (i, i, i, 255), np.uint8) for i in range(45)]
        self.recipe.update(featureMedia=True, graph=[
            dict(id="sheet", op="layers", origin=-4 / 35, layers=[
                dict(source="image", asset="test", fps=35, clock="linear-floor", span=1.2),
            ]),
        ])
        with patch("import_ae_media.media_frames", return_value=plates) as source:
            self.build()
        self.assertEqual(source.call_args.args[0], self.resource.parent)
        frames = self.render(width=3, height=3, n=71)
        # The bridge rounds progress to six decimals before seeking the sequence.
        ticks = [(i * 1_000_000 + 35) // 70 for i in range(1, 70)]
        self.assertEqual([v[0] for v in frames[1:-1]], [4 + t * 35 // 1_000_000 for t in ticks])

    def test_nonuniform_height_displaces_without_changing_constant_edges(self):
        height = np.full((27, 37, 4), (0, 0, 0, 255), np.uint8)
        height[:, :, 1] = np.arange(37) * 6
        height[:, 17:, 0] = 80
        effect = dict(id="water", op="glint", inputs=["plate", "plate", "B"],
                      amount=[[0, 0, "hold"], [.5, 1.5]])
        frames = self.surface(height, effect)
        np.testing.assert_array_equal(frames[1], height)
        self.assertGreater(np.max(np.abs(frames[2, :, :, 1].astype(int) - height[:, :, 1])), 5)
        np.testing.assert_array_equal(frames[2, :, :4], height[:, :4])
        np.testing.assert_array_equal(frames[2, :, -4:], height[:, -4:])

    def test_sequence_glint_filters_taps_before_the_displacement_gradient(self):
        y, x = np.indices((720, 720))
        field = np.full((720, 720, 4), (0, 0, 0, 255), np.uint8)
        field[:, :, 0] = 50 + ((x // 12) * (y // 12)) % 50
        self.recipe["graph"] = [
            dict(id="base", op="layers", layers=[dict(source="image", asset="stripes")]),
            dict(id="water", op="sequence-glint", inputs=["base", "B"], amount=1.5,
                 layers=[dict(source="image", asset="field", clock="linear-floor")]),
        ]
        # Red drives the height field. One-pixel stripes reveal subpixel errors on both axes.
        for width, height, row, col, expected in (
            (64, 64, 38, 49, [170, 5]),
            (128, 72, 48, 50, [148, 147]),
            (72, 128, 14, 48, [2, 53]),
        ):
            with self.subTest(size=(width, height)):
                image = np.full((height, width, 4), (0, 0, 0, 255), np.uint8)
                image[:, 1::2, 1] = 255
                image[1::2, :, 2] = 255
                textures = {"stripes": image, "field": field}

                def frames(root, asset, packed):
                    return [textures[asset]]

                with patch("import_ae_media.media_frames", side_effect=frames):
                    self.build(replace=True)
                self.render(width=width, height=height, n=3)
                result = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, height, width, 4)
                np.testing.assert_allclose(result[1, row, col, 1:3], expected, atol=1)

    def test_sequence_glint_samples_an_independent_height_field(self):
        image = np.zeros((19, 41, 4), np.uint8)
        image[:, :, 1] = np.arange(41) * 6
        image[:, :, 3] = 255
        image[:, 20:, 0] = 100
        field = dict(source="image", asset="test", clock="linear-floor")
        frames = self.surface(image, dict(id="water", op="sequence-glint", inputs=["plate", "B"],
                                          layers=[field], amount=[[0, 0, "hold"], [.5, 1.5]]))
        np.testing.assert_array_equal(frames[1], image)
        self.assertGreater(np.max(np.abs(frames[2, :, :, 1].astype(int) - image[:, :, 1])), 5)
        np.testing.assert_array_equal(frames[2, :, :4], image[:, :4])

    def test_reject_invalid_parameters(self):
        for effect in [dict(op="legacy-gaussian", amount=101), dict(op="edge-bow", reverse=1),
                       dict(op="edge-bow", bend=-.31), dict(op="glint", inputs=["A", "B"]),
                       dict(op="sequence-glint", layers=[]),
                       dict(op="sequence-glint", layers=[dict(source="A")]),
                       dict(op="glint", inputs=["A", "B", "A"], amount=5.1)]:
            with self.subTest(effect=effect), self.assertRaises(ValueError):
                self.recipe["graph"] = [dict(id="effect", **effect)]
                self.build(replace=True)
