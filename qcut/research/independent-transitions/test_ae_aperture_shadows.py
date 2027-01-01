"""Synthetic material and boundary tests for the adaptive aperture."""

import shutil
import struct
import sys
import unittest

from import_ae_media import HEADER_SIZE, compile_pack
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

    def staged_graph(self, name):
        self.binary = shutil.copy2(self.binary, self.root / "qcut-transition-host")
        self.env = {"HOME": str(self.root)}
        self.recipe["id"] = name
        self.material(noise=255)
        bundle = self.root / "transition-graphs"
        private = self.root / "Library/Application Support/QCut/TransitionMedia/v1"
        graph = compile_pack(self.recipe, None, bundle)
        pack = compile_pack(self.recipe, self.root, private)
        return graph, pack

    def midpoint(self):
        return self.render(preset=self.recipe["id"], n=3, width=32, height=18,
                           colors=((255,) * 4,) * 2)[1]

    @unittest.skipUnless(sys.platform == "darwin", "Requires bundled graph lookup")
    def test_imported_iris_maps_override_only_their_matching_bundle(self):
        graph, pack = self.staged_graph("ae-fusion-iris")
        self.assertEqual(self.midpoint(), (255,) * 4)
        self.env["QCUT_TRANSITION_MEDIA_ROOT"] = str(graph.parent)
        fallback = self.midpoint()
        self.assertLess(fallback[0], 255)
        self.env = {}
        self.assertEqual(self.midpoint(), fallback)
        self.env = {"HOME": str(self.root)}
        target = pack.rename(self.root / pack.name)
        pack.symlink_to(target)
        self.assertEqual(self.midpoint(), fallback)
        pack.unlink()
        self.assertEqual(self.midpoint(), fallback)

    @unittest.skipUnless(sys.platform == "darwin", "Requires bundled graph lookup")
    def test_unrelated_graph_keeps_bundle_priority(self):
        self.staged_graph("ae-unit")
        self.assertLess(self.midpoint()[0], 255)

    @unittest.skipUnless(sys.platform == "darwin", "Requires bundled graph lookup")
    def test_incompatible_or_corrupt_iris_maps_fall_back_to_bundle(self):
        graph, pack = self.staged_graph("ae-fusion-iris")
        data = pack.read_bytes()
        pack.unlink()
        fallback = self.midpoint()
        curve = graph.stat().st_size
        grain = curve + 16 + struct.unpack_from("<I", data, curve + 12)[0]

        def resized(raw):
            fields = raw[:HEADER_SIZE].split()[:3]
            header = b" ".join([*fields, str(len(raw)).encode()])
            return header.ljust(HEADER_SIZE - 1) + b"\n" + raw[HEADER_SIZE:]

        extra = bytearray(data + b"x")
        struct.pack_into("<I", extra, grain + 12, len(extra) - grain - 16)
        variants = {
            "stale version": data.replace(b"a" * 32, b"b" * 32, 1),
            "different graph": data[:HEADER_SIZE] + b"2" + data[HEADER_SIZE + 1:],
            "noncanonical header": data[:125] + b"\t" + data[126:],
            "wrong shape": data[:curve] + struct.pack("<I", 32) + data[curve + 4:],
            "corrupt curve": data[:curve + 16] + b"!" + data[curve + 17:],
            "corrupt grain": data[:grain + 16] + b"!" + data[grain + 17:],
            "missing grain": resized(data[:grain]),
            "truncated": resized(data[:-1]),
            "trailing file": resized(data + b"x"),
            "trailing compressed stream": resized(extra),
        }
        for case, raw in variants.items():
            with self.subTest(case=case):
                self.assertNotEqual(raw, data)
                pack.write_bytes(raw)
                self.assertEqual(self.midpoint(), fallback)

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
