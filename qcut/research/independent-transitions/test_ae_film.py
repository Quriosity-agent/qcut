"""Generated plates cover film edges, nested transforms and adjustment passes."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class FilmTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")

    def frames(self, *nodes, width=24, height=16):
        self.recipe["graph"] = list(nodes)
        self.build(replace=True)
        self.render(width=width, height=height, n=9)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(9, height, width, 4)

    def test_jpeg_negative_and_mismatched_header(self):
        from PIL import Image

        folder = self.resource / "images"
        folder.mkdir()
        asset = folder / "white.jpg"
        Image.new("RGB", (12, 8), "white").save(asset)
        plate = dict(id="film", op="layers", layers=[dict(source="image", asset=asset.name)])
        negative = dict(id="flip", op="negative", inputs=["film"])
        self.assertTrue(np.all(self.frames(plate, negative)[4] == (0, 0, 0, 255)))
        Image.new("RGB", (12, 8), "white").save(asset, format="PNG")
        with self.assertRaises(ValueError):
            self.frames(plate, negative)

    def test_half_coverage_negative_and_adjustment(self):
        from PIL import Image

        Image.new("RGBA", (5, 3), (255, 0, 0, 128)).save(self.seq / "00.png")
        plate = dict(id="film", op="layers", layers=[dict(source="image", asset="test")])
        negative = dict(id="flip", op="negative", inputs=["film"])
        self.assertTrue(np.all(self.frames(plate, negative)[4] == (0, 128, 128, 128)))
        clear = dict(id="clear", op="layers")
        blend = dict(id="fade", op="blend", inputs=["clear", "film"],
                     opacity=.5, mode="interpolate")
        self.assertTrue(np.all(self.frames(clear, plate, blend)[4] == (32, 0, 0, 64)))

    def test_parent_zoom_and_end_of_mask(self):
        clear = dict(id="clear", op="layers")
        card = dict(id="card", op="window", inputs=["clear", "A"], inner=True,
                    parentScale=[[0, .5], [.5, 1]], bridgeAtStop=True, stop=.5,
                    pose=dict(width=.5, height=.5, radius=200))
        p = self.frames(clear, card)
        np.testing.assert_array_equal(p[2, 8, 6], (0, 0, 0, 0))
        np.testing.assert_array_equal(p[2, 8, 12], A)
        np.testing.assert_array_equal(p[4, 4, 6], B)
        self.assertFalse(p[5].any())
        card["bridgeAtStop"] = False
        self.assertFalse(self.frames(clear, card)[4].any())
        card["bridgeAtStop"] = True
        with patch("test_ae_media.A", (64, 0, 0, 128)), patch("test_ae_media.B", (0, 0, 64, 128)):
            np.testing.assert_array_equal(self.frames(clear, card)[4, 8, 12], (48, 0, 64, 224))

    def test_directional_blur_preserves_encoded_premultiplication(self):
        clear = dict(id="clear", op="layers")
        bar = dict(id="bar", op="window", inputs=["clear", "A"], pose=dict(height=.25))
        blur = dict(id="soft", op="directional-blur", inputs=["bar"], amount=100)
        p = self.frames(clear, bar, blur, width=32, height=64)[4]
        self.assertTrue(0 < p[23, 16, 3] < 255)
        np.testing.assert_allclose(p[:, :, 0], p[:, :, 3] * (180 / 255), atol=2)
        blur["vertical"] = False
        self.assertEqual(self.frames(clear, bar, blur, width=32, height=64)[4, 22, 16, 3], 0)
        blur["amount"] = 0
        self.assertGreater(self.frames(clear, bar, blur, width=32, height=64)[4, 23, 16, 3], 0)
        self.frames(clear, bar, blur, width=1, height=1)

    def test_single_direction_filters_at_output_pixel_centers(self):
        # The 32-pixel input becomes a 16-texel plate with one red texel at 6.5.
        plate = np.zeros((32, 32, 4), np.uint8)
        plate[:, :, 3] = 255
        plate[:, 12:14, 0] = 255
        count = 39.6
        offsets = np.arange(-39, 40) / count
        weights = np.exp(-4.5 * offsets ** 2)
        centers = (np.arange(8, 18) + .5) / 2
        taps = np.rint((centers[:, None] + offsets * 1.6) * 256) / 256
        red = np.maximum(0, 1 - np.abs(taps - 6.5)) * 255
        expected = np.rint(red @ weights / weights.sum())

        for vertical in (False, True):
            blur = dict(id="smear", op="directional-blur", amount=100, vertical=vertical)
            self.recipe["graph"] = [blur]
            self.build(replace=True)
            source = plate.transpose(1, 0, 2) if vertical else plate
            frame = self.render_frames(source, source, n=3)[1]
            line = frame[:, 16, 0] if vertical else frame[16, :, 0]
            np.testing.assert_allclose(line[8:18], expected, atol=1)

    def test_legacy_composition_trim_is_versioned(self):
        from PIL import Image

        # The last node switches on at 1.25 s. The ten microsecond trim places
        # tick 10/16 just to its left. A custom pack keeps its own clock.
        graph = [dict(id="p0", op="layers", layers=[dict(source="image", asset="test")])]
        graph.extend(dict(id=f"p{i}", op="negative", inputs=[f"p{i-1}"])
                     for i in range(1, 11))
        graph[-1]["start"] = 1.25
        version = "078e7d146770d27b34055c56ae547eea"

        def sample(name, digest, trim, seconds=2, tick=10):
            folder = self.root / "123" / digest / "AmazingFeature" / "resource" / "seq" / "test"
            folder.mkdir(parents=True, exist_ok=True)
            Image.new("RGBA", (2, 2), (255, 0, 0, 255)).save(folder / "00.png")
            self.recipe.update(id=name, packageHash=digest, graph=graph, seconds=seconds, trim=trim)
            self.build(replace=True)
            return self.render(preset=name, n=16)[tick]

        film = "ae-sliding-film"
        trimmed = sample(film, version, 1e-5)
        untrimmed = sample("ae-unit", version, 0)
        self.assertNotEqual(trimmed, untrimmed)
        self.assertEqual(sample(film, version, 0), trimmed)
        self.assertEqual(sample(film, "a" * 32, 0), untrimmed)
        self.assertEqual(sample(film, version, .01), trimmed)

        # Liquid instead reaches its exact midpoint at tick 8/16.
        graph[-1]["start"] = .62
        liquid = "ae-liquid"
        version = "4f3d7423079853528cb5b026ec8badc2"
        exact = sample("ae-unit", version, 0, 1.24, 8)
        early = sample("ae-unit", version, 1e-5, 1.24, 8)
        self.assertNotEqual(exact, early)
        self.assertEqual(sample(liquid, version, 1e-5, 1.24, 8), exact)
        self.assertEqual(sample(liquid, version, 0, 1.24, 8), exact)
        self.assertEqual(sample(liquid, "a" * 32, 1e-5, 1.24, 8), early)
        self.assertEqual(sample(liquid, version, .01, 1.24, 8), early)

    def test_invalid_film_options(self):
        for node in (dict(op="window", parentScale=-1), dict(op="window", bridgeAtStop=1),
                     dict(op="directional-blur", amount=201), dict(op="negative", inputs=["A", "B"])):
            with self.subTest(node=node), self.assertRaises(ValueError):
                self.frames(dict(id="invalid", **node))

    def test_backside_projection_and_edge_on_views(self):
        clear = dict(id="clear", op="layers")
        tile = dict(id="tile", op="window", inputs=["clear", "A"],
                    pose=dict(cx=.25, cy=.25, width=.5, height=.5))
        card = dict(id="card", op="window", inputs=["clear", "tile"])
        for pitch, yaw, expected in ((0, 180, (4, 18)), (180, 0, (12, 6)), (180, 180, (12, 18))):
            with self.subTest(pitch=pitch, yaw=yaw):
                p = self.frames(clear, tile, card | dict(pose=dict(pitch=pitch, yaw=yaw)))[4]
                np.testing.assert_array_equal(p[expected], A)
                self.assertFalse(p[4, 6].any())
        edge = card | dict(pose=dict(yaw=90))
        self.assertFalse(self.frames(clear, tile, edge)[4].any())

    def test_overshoot_is_limited_to_rotation_values(self):
        card = dict(id="card", op="window")
        arc = [[0, 0, [.25, -.3, .75, 1.2]], [1, 1]]
        self.frames(card | dict(pose=dict(degrees=arc, pitch=arc)))
        for pose in (dict(opacity=arc), dict(yaw=[[0, 0, [-.3, 0, 1, 1]], [1, 90]]),
                     dict(degrees=[[0, 0, [0, 0, 1, 3]], [1, 90]]), dict(yaw=36001)):
            with self.subTest(pose=pose), self.assertRaises(ValueError):
                self.frames(card | dict(pose=pose))

    def test_centered_parent_pan_and_inverse_lens(self):
        clear = dict(id="clear", op="layers")
        card = dict(id="moving", op="window", inputs=["clear", "A"], parentScale=.5,
                    pose=dict(cx=1, width=.5, height=.75))
        projected = dict(id="lens", op="pincushion-lens", inputs=["moving"], fov=90)
        original = self.frames(clear, card, width=64, height=32)[4]
        lens = self.frames(clear, card, projected, width=64, height=32)[4]
        np.testing.assert_array_equal(original[16, 48], A)
        self.assertEqual(original[16, 58, 3], 0)
        self.assertGreater(lens[16, 58, 3], 0)
        with self.assertRaises(ValueError):
            self.frames(clear, card, projected | dict(fov=151))

    def test_adaptive_return_uses_one_time_inverse(self):
        from PIL import Image

        digest = "10dba108ec7358e5da62b4983cbb6ead"
        # A single stationary excursion, split at its peak in earlier archives.
        plain = [[0, 0, [1 / 6, 0, 5 / 6, -.4]], [1, 0]]
        split = [[0, 0, [3 / 19, 0, 12 / 19, 1]],
                 [19 / 27, -.4 * 4 / 9, [7 / 16, 0, 13 / 16, .25]], [1, 0]]

        def render(motion, *, name="ae-unit", version=digest, crop="fit-adaptive"):
            directory = self.root / "123" / version / "AmazingFeature" / "resource" / "seq" / "test"
            directory.mkdir(parents=True, exist_ok=True)
            grid = np.zeros((48, 48, 4), np.uint8)
            grid[:, ::2] = A
            Image.fromarray(grid).save(directory / "00.png")
            plate = dict(source="image", asset="test", crop=crop, scale=.56, motion=motion)
            self.recipe.update(id=name, packageHash=version, graph=[dict(id="cursor", op="layers", layers=[plate])])
            self.build(replace=True)
            self.render(preset=name, n=17, width=128, height=96)
            return (self.root / (name + ".rgba")).read_bytes()

        corrected = render(dict(panX=plain, panOffsets=True))
        legacy = dict(panX=split)
        self.assertEqual(render(legacy, name="ae-swipe-open"), corrected)
        self.assertNotEqual(render(legacy), corrected)
        self.assertNotEqual(render(legacy, name="ae-swipe-open", version="b" * 32), corrected)
        altered = [split[0], [19 / 27, -.4 * 4 / 9, [7 / 16, 0, 13 / 16, .5]], split[2]]
        self.assertNotEqual(render(dict(panX=altered), name="ae-swipe-open"), corrected)
        for motion, crop in ((dict(panX=plain), "fit-adaptive"),
                             (dict(panX=plain, panOffsets=True), "fit"),
                             (dict(panX=plain, panOffsets=1), "fit-adaptive"),
                             (dict(panOffsets=True), "fit-adaptive")):
            with self.subTest(motion=motion, crop=crop), self.assertRaises(ValueError):
                render(motion, crop=crop)

    def test_adaptive_plate_uses_mean_dimension(self):
        from PIL import Image

        Image.new("RGBA", (8, 8), A).save(self.seq / "00.png")
        layer = dict(source="image", asset="test", crop="fit-adaptive", scale=.5)
        card = dict(id="plate", op="layers", layers=[layer])
        for width, height in ((24, 24), (48, 24), (24, 48)):
            pixels = self.frames(card, width=width, height=height)[4]
            self.assertEqual(np.count_nonzero(pixels[..., 3]), ((width + height) // 4) ** 2)
