"""A synthetic flat grid exercises import, binary validation and cloth travel."""

import struct
import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


def serialized(size):
    data = bytearray(size)
    signature = b"%SerializedFormat%@\n"
    data[:len(signature)] = signature
    return data


def write_fixture(resource):
    models, images = resource / "models", resource / "images"
    models.mkdir()
    images.mkdir()
    y, x = np.indices((51, 51)).reshape(2, -1)
    uv = np.stack((x, y), axis=-1)[:, None] + [[0, 1], [0, 0], [1, 0], [1, 1]]
    uv = uv.reshape(-1, 2)
    index = uv[:, 0] + 52 * uv[:, 1]
    data = serialized(616379)
    vertices = np.ndarray((len(uv), 14), "<f4", buffer=data, offset=1285)
    vertices[:, 10:12] = uv / 51
    vertices[:, [0, 2]] = 2 * vertices[:, 10:12] - 1
    vertices[:, 12] = (index % 512 + .5) / 512
    vertices[:, 13] = 1 - ((index // 512) * 60 + .5) / 512
    struct.pack_into("<2I", data, 1277, 24, vertices.size)
    start = 1285 + vertices.nbytes + 1129
    indices = np.ndarray((51 * 51, 6), "<u2", buffer=data, offset=start)
    indices[:] = np.arange(51 * 51)[:, None] * 4 + [0, 1, 2, 0, 2, 3]
    struct.pack_into("<2I", data, start - 8, 22, indices.size)
    (models / "Collection.fbx.model").write_bytes(data)
    for key, size, values in [("vat", 1573598, [1/19, .5, .25]),
                              ("vnrm", 1573600, [.5, 0, .5])]:
        data = serialized(size)
        pixels = 512 * 512 * 6
        offset = size - pixels
        header = b"floattexture" + struct.pack("<4I", pixels, 512, 512, 1)
        data[offset - len(header):offset] = header
        np.ndarray((512, 512, 3), "<f2", buffer=data, offset=offset)[:] = values
        (images / f"Collection_{key}.exr.texture").write_bytes(data)


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class CurtainTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")
        self.recipe.update(seconds=59/30, graph=[dict(id="fabric", op="vat-curtain", inputs=["A", "B"])])

    def test_flat_grid_travels_in_screen_heights(self):
        write_fixture(self.resource)
        self.build()
        self.render(n=5, width=128, height=64)
        frames = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 64, 128, 4)
        np.testing.assert_array_equal(frames[0, 32, 64], A)
        np.testing.assert_array_equal(frames[-1, 32, 64], B)
        self.assertTrue(np.all(frames[..., 3] == 255))
        np.testing.assert_array_equal(frames[2, 32, 3], B)
        self.assertGreater(frames[2, 32, 20, 0], 160)
        self.assertLess(frames[3, 32, 13, 0], frames[1, 32, 13, 0])

    def test_reject_aliased_atlas_and_bad_topology(self):
        write_fixture(self.resource)
        texture = self.resource / "images/Collection_vat.exr.texture"
        source = texture.rename(self.root / "elsewhere")
        texture.symlink_to(source)
        with self.assertRaises(ValueError):
            self.build()
        texture.unlink()
        source.rename(texture)
        mesh = self.resource / "models/Collection.fbx.model"
        with mesh.open("r+b") as stream:
            stream.seek(1285 + 51 * 51 * 4 * 14 * 4 + 1129)
            stream.write(b"\xff\xff")
        with self.assertRaises(ValueError):
            self.build()
        self.assertFalse((self.root / "ae-unit.qcae").exists())

    def test_missing_resources_and_duplicate_operations(self):
        from import_ae_media import compile_pack, is_asset_free

        self.assertFalse(is_asset_free(self.recipe))
        with self.assertRaises(ValueError):
            compile_pack(self.recipe, None, self.root)
        self.recipe["graph"].append(dict(id="second", op="vat-curtain", inputs=["fabric", "B"]))
        with self.assertRaises(ValueError):
            self.build()

    def test_host_rejects_malformed_payload(self):
        for bad in (np.zeros((1, 1, 4), np.uint8), np.full((3120, 312, 4), 255, np.uint8)):
            with self.subTest(shape=bad.shape), patch("import_ae_curtain.curtain_frames", return_value=bad):
                self.build(replace=True)
                self.probe_failure("ae-unit")
