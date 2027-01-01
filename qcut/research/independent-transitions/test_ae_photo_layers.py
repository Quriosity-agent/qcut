"""Render animated cards, adjustment layers and mattes with synthetic colors."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipUnless(np is not None, "numpy and Pillow required")
class PhotoLayerTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def frames(self, *nodes):
        self.recipe["graph"] = list(nodes)
        self.build(replace=True)
        self.render(width=64, height=32, n=5)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 32, 64, 4)

    def test_bottom_anchor_rotates_around_edge(self):
        card = dict(id="card", op="window", anchor=[.5, 1],
                    pose=dict(width=.25, height=.5, degrees=90))
        pixels = self.frames(card)[2]
        self.assertTrue((pixels[8:24, 32:48] == B).all())
        self.assertTrue((pixels[:, :32] == A).all())
        self.assertTrue((pixels[:, 48:] == A).all())

    def test_spatial_progress_follows_curve(self):
        path = [[0, 1, .33, .33, .67, .67, .25, .25, .25, .75, .75, .75, .75, .25]]
        card = dict(id="card", op="window", path=path, pose=dict(width=.125, height=.25))
        pixels = self.frames(card)
        self.assertTrue((pixels[2, 20, 32] == B).all())
        self.assertTrue((pixels[2, 8, 32] == A).all())
        self.assertTrue((pixels[1] == pixels[3, :, ::-1]).all())

    def test_legacy_flip_keeps_the_spatial_center_during_a_turn(self):
        name = "ae-flipping-flash"
        version = "3a51e0ef06036df5064fa34aecbb1f4f"
        ease = [.000875, 1, .578766, 1]
        scalar = [[.125, 1.5671875000000002, ease], [.791667, .5]]
        path = [[.125, .791667, *ease, 2006 / 1280, .5, 1896.59917449951 / 1280,
                 .5, 652.176072120667 / 1280, .5, .5, .5]]
        y, x = np.indices((36, 64))
        grid = np.full((36, 64, 4), 255, np.uint8)
        grid[..., :3] = ((x + y) % 2 * 255)[..., None]

        def render(digest, *, explicit):
            pose = dict(width=.6, height=.6, yaw=35, degrees=-4)
            card = dict(id="card", op="window", inner=True, pose=pose)
            if explicit:
                card["path"] = path
            else:
                pose["cx"] = scalar
            self.recipe.update(id=name, packageHash=digest, graph=[card])
            self.build(replace=True)
            return self.render_frames(np.zeros_like(grid), grid, preset=name, n=25)

        expected = render(version, explicit=True)
        np.testing.assert_array_equal(render(version, explicit=False), expected)
        self.assertFalse(np.array_equal(render("b" * 32, explicit=False), expected))

    def test_shadow_and_fill_keep_cutout(self):
        nodes = [
            dict(id="blank", op="layers"),
            dict(id="card", op="window", inputs=["blank", "A"], pose=dict(width=.5)),
            dict(id="paper", op="fill", inputs=["card"], color=[160, 80, 0]),
            dict(id="shaded", op="drop-shadow", inputs=["paper"], radius=120),
        ]
        pixels = self.frames(*nodes)[2]
        self.assertTrue((pixels[16, 32] == (160, 80, 0, 255)).all())
        self.assertTrue((pixels[16, 0] == 0).all())
        self.assertTrue(0 < pixels[16, 15, 3] < 255)
        nodes[2]["useAlpha"] = False
        self.assertTrue((self.frames(*nodes)[2] == (160, 80, 0, 255)).all())

    def test_gaussian_spreads_on_both_axes(self):
        nodes = [
            dict(id="blank", op="layers"),
            dict(id="card", op="window", inputs=["blank", "A"], pose=dict(width=.5, height=.5)),
            dict(id="blur", op="gaussian-blur", inputs=["card"], quality=.42,
                 amount=[[0, 0, "hold"], [.5, 80]]),
        ]
        data = self.frames(*nodes)
        self.assertEqual(data[1, 7, 32, 3], 0)
        self.assertEqual(data[1, 16, 15, 3], 0)
        self.assertTrue(0 < data[2, 7, 32, 3] < 255)
        self.assertTrue(0 < data[2, 16, 15, 3] < 255)

    def test_blend_channels(self):
        for mode, rgb in (("overlay", [105, 3, 0]), ("soft-light", [127, 4, 0]),
                          ("interpolate", [90, 20, 100])):
            node = dict(id="blend", op="blend", mode=mode, opacity=.5 if mode == "interpolate" else 1)
            with self.subTest(mode=mode):
                np.testing.assert_allclose(self.frames(node)[2, 0, 0, :3], rgb, atol=1)

    def test_invalid_parameters(self):
        for node in (dict(op="fill", color=[1, 2]), dict(op="window", anchor=[.5, 10]),
                     dict(op="window", path=[[0] * 14]), dict(op="window", path=[]),
                     dict(op="drop-shadow", radius=129), dict(op="gaussian-blur", quality=-.1)):
            with self.subTest(node=node), self.assertRaises(ValueError):
                self.frames(dict(node, id="invalid"))

    def test_photo_plane_projects_and_turns_edge_on(self):
        plane = dict(id="photo", op="photo-plane", turn=[[0, 0], [1, 180]],
                     zoom=[[0, 1], [2, .5, .25, 0]])
        pixels = self.frames(plane)
        self.assertTrue((pixels[1, 16, 48] == B).all())
        self.assertTrue((pixels[1, :, :20] == A).all())
        self.assertTrue((pixels[2] == A).all())
        self.assertTrue((pixels[3, 16, 48] == B).all())

    def test_reject_bad_plane(self):
        for data in (dict(zoom=[[0, 1], [0, 2]]), dict(zoom=[[1, 1, 3]]), dict(fov=180)):
            with self.subTest(data=data), self.assertRaises(ValueError):
                self.frames(dict(id="plane", op="photo-plane", **data))

    def test_inflation_samples_the_inset_grid_even_at_zero_bend(self):
        y, x = np.indices((144, 256))
        plate = np.full((144, 256, 4), (0, 0, 128, 255), np.uint8)
        plate[..., 0], plate[..., 1] = (x % 2) * 255, (y % 2) * 255
        self.recipe["graph"] = [dict(id="puff", op="inflate", inputs=["B"], amount=0)]
        self.build()
        flat = self.render_frames(plate, plate, n=5)[2]
        np.testing.assert_array_equal(flat[0, 0], (7, 4, 128, 255))
        np.testing.assert_array_equal(flat[-1, -1], (248, 251, 128, 255))
        self.recipe["graph"][0]["amount"] = 1
        self.build(replace=True)
        curved = self.render_frames(plate, plate, n=5)[2]
        self.assertTrue(np.all(curved[..., 3] == 255))
        # Alternating rows and columns expose the asymmetric UV inset at each corner.
        np.testing.assert_array_equal(curved[[0, 0, -1, -1], [0, -1, 0, -1]], [
            (42, 145, 128, 255), (219, 142, 128, 255),
            (42, 110, 128, 255), (219, 113, 128, 255),
        ])
        for sample in (plate[:1, :1], plate[:3, :5]):
            pixels = self.render_frames(sample, sample, n=5)
            self.assertTrue(np.all(pixels[:, :, :, 3] == 255))

    def test_inflation_preserves_the_asymmetric_inset_on_a_wide_strip(self):
        plate = np.zeros((32, 1080, 4), np.uint8)
        plate[:, 1::2, 0] = 255
        plate[..., 3] = 255
        self.recipe["graph"] = [dict(id="puff", op="inflate", inputs=["B"], amount=1)]
        self.build()
        curved = self.render_frames(plate, plate, n=5)[2]
        # The alternating red columns expose UV drift at both long edges.
        np.testing.assert_array_equal(curved[[0, -1], ::216, 0], [
            [158, 54, 7, 50, 93], [160, 53, 24, 50, 118],
        ])
        self.assertTrue(np.all(curved[..., 3] == 255))

    def test_inflation_and_color_dodge(self):
        cut = dict(id="cut", op="window", pose=dict(width=.25))
        puff = dict(id="puff", op="inflate", inputs=["cut"], amount=1)
        pixels = self.frames(cut, puff)
        self.assertTrue((pixels[2, 16, 22] == B).all())
        self.assertTrue((pixels[2, 16, 16] == A).all())
        white = dict(id="white", op="layers", base="white")
        burn = dict(id="bright", op="blend", inputs=["A", "white"], mode="color-dodge")
        self.assertTrue((self.frames(white, burn)[2] == (255, 255, 0, 255)).all())
        with self.assertRaises(ValueError):
            self.frames(cut, dict(puff, amount=1.1))
