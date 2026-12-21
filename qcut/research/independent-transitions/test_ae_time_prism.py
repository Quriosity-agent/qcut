"""Generated fixtures for the displaced prism clock, curve reader and color passes."""

import unittest

from import_time_prism import CURVES, curves
from test_ae_media import A, B, MediaFixture, np


class TimePrismTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")
        self.layers = [dict(source="image", asset=asset) for asset in
                       ("time-prism-curves", "mask", "test", "test", "test")]
        self.recipe.update(seconds=1.35, graph=[dict(id="ripple", op="time-prism", layers=self.layers)])

    def test_reject_missing_or_invalid_maps(self):
        for layers in (self.layers[:-1], [dict(source="A"), *self.layers[1:]],
                       [*self.layers[:-1], dict(source="image", asset="test", blend="screen")]):
            self.recipe["graph"][0]["layers"] = layers
            with self.subTest(layers=layers), self.assertRaises(ValueError):
                self.build()

    @unittest.skipIf(np is None, "Requires Pillow and NumPy")
    def test_curve_dimensions_and_containment(self):
        from PIL import Image

        folder = self.resource / "image"
        folder.mkdir()
        path = folder / (CURVES[0] + ".png")
        Image.new("RGB", (511, 1)).save(path)
        with self.assertRaisesRegex(ValueError, "dimensions"):
            next(curves(self.resource))
        outside = self.root / "other.png"
        path.rename(outside)
        path.symlink_to(outside)
        with self.assertRaisesRegex(ValueError, "inside"):
            next(curves(self.resource))

    @unittest.skipIf(np is None, "Requires Pillow and NumPy")
    def test_map_selects_source_and_premultiplied_overlay(self):
        from PIL import Image

        folder = self.resource / "image"
        folder.mkdir()
        for name in CURVES:
            value = (0, 0, 0, 255)
            if name in ("scale", "input0_fallOff") or name.endswith("scaleStart"):
                value = (127, 127, 127, 255)
            if name == "motionBlur_positionX":
                value = (255, 0, 0, 255)
            Image.new("RGBA", (512, 1), value).save(folder / (name + ".png"))
        mask = self.seq.parent / "mask"
        mask.mkdir()
        Image.new("RGBA", (1, 1), (0, 0, 0, 128)).save(mask / "mask_0.png")
        Image.new("RGBA", (1, 1)).save(self.seq / "test_0.png")
        orange = self.seq.parent / "orange"
        orange.mkdir()
        Image.new("RGBA", (1, 1), (100, 20, 0, 128)).save(orange / "orange_0.png")
        self.layers[2]["asset"] = "orange"
        self.build()
        for width, height in ((1, 1), (12, 7), (7, 12)):
            frames = self.render(n=5, width=width, height=height)
            self.assertEqual(frames, [A, (230, 30, 0, 255), (50, 30, 200, 255), (50, 30, 200, 255), B])


if __name__ == "__main__":
    unittest.main()
