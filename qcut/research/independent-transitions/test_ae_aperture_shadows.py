"""Synthetic material and boundary tests for the adaptive aperture."""

import unittest

from import_ae_media import compile_pack
from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ApertureShadowTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")
        self.effect = dict(id="blur", op="adaptive-bokeh", amount=40, quality=.7,
                           region=1, light=4, dark=2)
        self.recipe["graph"] = [self.effect]
        self.folder = self.resource.parent / "effects/LumiBokehBlur/image"

    def material(self, *, noise=0):
        from PIL import Image

        self.folder.mkdir(exist_ok=True, parents=True)
        ramp = np.rint(np.arange(64) * 255 / 63).astype(np.uint8)
        cube = np.empty((64, 64, 64, 3), np.uint8)
        cube[..., 0] = ramp
        cube[..., 1] = ramp[:, None]
        cube[..., 2] = ramp[:, None, None]
        tiles = cube.reshape(8, 8, 64, 64, 3).transpose(0, 2, 1, 3, 4)
        Image.fromarray(tiles.reshape(512, 512, 3)).save(self.folder / "darkFilter.png")
        Image.new("L", (256, 256), noise).save(self.folder / "noise.png")

    def test_legacy_pack_and_explicit_shadow_maps(self):
        def white():
            return self.render(n=3, width=54, height=32, colors=((255,) * 4,) * 2)[1]

        self.build()
        legacy = white()
        self.material()
        self.build(replace=True)
        dark = white()
        self.assertEqual(dark[3], 255)
        self.assertAlmostEqual(dark[0], 229.5, delta=1)
        self.assertLess(dark[0], legacy[0])
        self.material(noise=255)
        self.build(replace=True)
        self.assertEqual(white(), (255,) * 4)

    def test_subpixel_discs_bypass_only_the_highlights(self):
        image = np.zeros((72, 72, 4), np.uint8)
        image[..., 3] = 255
        image[36, 36, 0] = 255
        self.effect.update(amount=.99, dark=0)
        self.build()
        np.testing.assert_array_equal(self.render_frames(image, image, n=3)[1], image)
        self.effect["amount"] = 1
        self.build(replace=True)
        self.assertGreater(self.render_frames(image, image, n=3)[1, 36, 35, 0], 0)

    def test_tiny_disc_keeps_the_shadow_prefilter(self):
        self.material()
        self.effect["amount"] = 12
        self.build()
        white = (255,) * 4
        pixel = self.render(n=3, width=5, height=5, colors=(white, white))[1]
        self.assertEqual(pixel, (247, 247, 247, 255))

    def test_reject_incomplete_or_malformed_material(self):
        from PIL import Image

        self.material()
        Image.new("L", (256, 255)).save(self.folder / "noise.png")
        with self.assertRaisesRegex(ValueError, "dimensions"):
            self.build()
        self.material()
        with Image.open(self.folder / "darkFilter.png") as original:
            pixels = original.copy()
        pixels.putpixel((0, 0), (1, 2, 3))
        pixels.save(self.folder / "darkFilter.png")
        with self.assertRaisesRegex(ValueError, "separable"):
            self.build()
        self.material()
        (self.folder / "noise.png").unlink()
        with self.assertRaises((OSError, ValueError)):
            self.build()

    def test_wrong_texture_shape_is_rejected_before_decoding(self):
        self.material()
        path = self.build()
        data = bytearray(path.read_bytes())
        bare = self.root / "bare"
        size = compile_pack(self.recipe, None, bare).stat().st_size
        data[size:size + 4] = (128).to_bytes(4, "little")
        path.write_bytes(data)
        self.probe_failure("ae-unit")
