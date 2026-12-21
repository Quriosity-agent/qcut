"""Verify animated local plates and reflected layer edges with generated inputs."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipUnless(np is not None, "numpy and Pillow required")
class PlateMotionTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.resource.joinpath("images").mkdir()
        self.recipe["layers"] = [dict(source="image", asset="card.png", motion={})]
        self.layer = self.recipe["layers"][0]

    def pixels(self):
        from PIL import Image
        card = np.zeros((4, 4, 4), np.uint8)
        card[:, :, 0] = np.arange(16).reshape(4, 4) * 8
        card[:, :, 3] = 255
        Image.fromarray(card).save(self.resource / "images" / "card.png")
        self.build(replace=True)
        self.render(width=4, height=4, n=5)
        output = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 4, 4, 4)
        return card, output

    def test_turn_and_pivot(self):
        self.layer.update(motion=dict(angle=[[0, 0, "hold"], [.5, 90]]))
        card, output = self.pixels()
        np.testing.assert_array_equal(output[1], card)
        np.testing.assert_array_equal(output[2], np.rot90(card, -1))
        self.layer.update(motion=dict(x=.75, y=.25))
        card, output = self.pixels()
        np.testing.assert_array_equal(output[2, 1:, :-1], card[:-1, 1:])
        self.assertEqual(tuple(output[2, 0, 0]), A)

    def test_zoom_and_saturation(self):
        self.layer.update(motion=dict(scale=2, saturation=[[0, 0, "hold"], [.5, -1]]))
        _, output = self.pixels()
        self.assertEqual(tuple(output[1, 0, 0]), (30, 0, 0, 255))
        self.assertEqual(tuple(output[2, 0, 0]), (6, 6, 6, 255))

    def test_shift_after_crop(self):
        self.layer.update(crop="height", wide=dict(mirror=True), motion=dict(offsetX=1))
        card, output = self.pixels()
        np.testing.assert_array_equal(output[1], card[:, ::-1])

    def test_reflect_outside_a_window(self):
        self.recipe.pop("base")
        self.recipe.pop("layers")
        self.recipe["graph"] = [dict(id="card", op="window", mirror=True,
                                     pose=dict(cx=-.6, width=.5, height=.5))]
        self.build(replace=True)
        self.assertEqual(self.render()[1:-1], [B] * 7)
        self.recipe["graph"][0]["mirror"] = 1
        with self.assertRaises(ValueError):
            self.build(replace=True)

    def test_reject_malformed_motion(self):
        for motion in ([], {"bad": 1}, {"x": 9}, {"scale": 0}, {"saturation": 2},
                       {"angle": [[.1, 1], [.1, 2]]}, {"offsetX": float("nan")}):
            self.layer["motion"] = motion
            with self.subTest(motion=motion), self.assertRaises(ValueError):
                self.build(replace=True)
