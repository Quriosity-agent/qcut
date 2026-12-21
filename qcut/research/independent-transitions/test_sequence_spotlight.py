"""Spotlight tests isolate the independently clamped plate clocks."""

import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class SpotlightTests(MediaFixture):
    def plates(self, mask_size=500):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="spotlight", frames=42,
                           resourceId="123", packageHash="a" * 32)
        parent = self.resource.parent
        for name, side, first, last in (
            ("dust", 800, 16, 57), ("spotlight", 600, 16, 57),
            ("spotlightMask", mask_size, 16, 55), ("curtain", 400, 16, 57),
            ("displacement", 500, 31, 45), ("filter", 512, 30, 48),
        ):
            path = parent / "seq" / name
            path.mkdir(parents=True)
            for index in range(first, last + 1):
                color = {"dust": (index, 0, 0, 255), "curtain": (0, index, 0, 255)}
                sample = Image.new("RGBA", (side, side), color.get(name, (0,) * 4))
                sample.save(path / f"{name}_{index}.png")

        root = parent / "effects/lumi_adjust"
        (root / "resource").mkdir(parents=True)
        (root / "image").mkdir()
        Image.new("RGB", (289, 374)).save(root / "resource/lut_combine_all.png")
        for name in ["n1", "n2"]:
            Image.new("L", (256, 100)).save(root / "image" / f"{name}.png")
        self.build()

    def test_additive_dust_and_opaque_curtain(self):
        self.plates()
        frames = self.render("seq-unit", n=85, width=7, height=13)
        for i in range(1, 84):
            with self.subTest(frame=i):
                index = 16 + i // 2
                self.assertEqual(frames[i], (index, index, 0, 255))

    def test_mask_shape(self):
        self.plates(mask_size=400)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
