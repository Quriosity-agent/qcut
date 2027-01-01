"""Exercise optional warp meshes with synthetic grids and stripe images."""

import io
import shutil
import struct
import sys
import unittest

from ae_warp_uv import decode_warp_uv
from import_ae_media import compile_pack, write_texture
from test_ae_media import MediaFixture, np


def synthetic_plane():
    data = bytearray(473308)
    data[:20] = b"%SerializedFormat%@\n"
    struct.pack_into("<I", data, 20, 2)
    data[108:113] = b"Plane"
    struct.pack_into("<I", data, 218, 6401 * 16)
    grid = np.frombuffer(data, "<f4", 6401 * 16, 222).reshape(-1, 16)
    index = np.arange(6401) % (102 * 52)
    xy = np.column_stack((index % 102 / 101, index // 102 / 51))
    grid[:, :2] = 2 * xy - 1
    grid[:, 3:5] = .0002 + .9996 * xy
    return data


@unittest.skipIf(np is None, "Requires NumPy")
class WarpGridTests(unittest.TestCase):
    def test_import_corrects_origin_and_validates_duplicate_positions(self):
        data = synthetic_plane()
        uv = decode_warp_uv(data).view("<f4").reshape(52, 102, 2)
        np.testing.assert_allclose(uv[0, 0], [.0002, .0002], atol=1e-7)
        np.testing.assert_allclose(uv[-1, -1], [.9998, .9998], atol=1e-7)
        grid = np.frombuffer(data, "<f4", 6401 * 16, 222).reshape(-1, 16)
        grid[-1, 3] += .00001
        with self.assertRaisesRegex(ValueError, "Conflicting"):
            decode_warp_uv(data)

    def test_incomplete_nonfinite_and_unsupported_meshes(self):
        data = synthetic_plane()
        grid = np.frombuffer(data, "<f4", 6401 * 16, 222).reshape(-1, 16)
        with self.assertRaises(ValueError):
            decode_warp_uv(data[:-1])
        for col, value in [(3, np.nan), (4, np.inf), (0, .101), (1, -2), (3, .75)]:
            with self.subTest(col=col, value=value):
                old = grid[0, col]
                grid[0, col] = value
                with self.assertRaises(ValueError):
                    decode_warp_uv(data)
                grid[0, col] = old
        grid[5303] = grid[0]
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            decode_warp_uv(data)


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class WarpPackTests(MediaFixture):
    def plane(self, swipe=False):
        name, resource, version, op = (
            ("ae-swipe-open", "7617028996387228990", "10dba108ec7358e5da62b4983cbb6ead", "fisheye")
            if swipe else
            ("ae-wave-blur", "7628433776200142105", "5fccfea14ae04ad513185fa97ba181c3", "inflate"))
        self.recipe = dict(id=name, resourceId=resource, packageHash=version, seconds=1,
                           graph=[dict(id="mesh", op=op, amount=1)])
        path = self.root / resource / version / "AmazingFeature/effects/LumiWarp/mesh/plane.mesh"
        path.parent.mkdir(parents=True)
        return path

    def midpoint(self):
        frame = np.full((64, 192, 4), 255, np.uint8)
        frame[:, ::2, 0] = 0
        frame[::2, :, 1] = 0
        return self.render_frames(frame, frame, preset=self.recipe["id"], n=3)[1]

    def test_both_legacy_graphs_and_private_extensions(self):
        for swipe in (False, True):
            mesh = self.plane(swipe)
            bare = self.build().read_bytes()
            fallback = self.midpoint()
            mesh.write_bytes(synthetic_plane())
            imported = self.build(replace=True).read_bytes()
            self.assertEqual(imported[128:len(bare)], bare[128:])
            self.assertTrue(np.any(fallback != self.midpoint()))
            self.recipe["packageHash"] = "f" * 32
            self.assertEqual(len(self.build(replace=True).read_bytes()), len(bare))

    def test_reject_invalid_extension_and_links(self):
        mesh = self.plane()
        bare = self.build().read_bytes()
        mesh.symlink_to(self.root / "source")
        (self.root / "source").write_bytes(synthetic_plane())
        with self.assertRaises(ValueError):
            self.build(replace=True)
        for shape, value in [((52, 204, 4), np.nan), ((52, 204, 4), .9), ((52, 203, 4), 0)]:
            tex = np.zeros(shape, np.uint8)
            tex[0, 0] = list(struct.pack("<f", value))
            texture = io.BytesIO()
            write_texture(texture, [tex])
            end = bare[128:] + texture.getvalue()
            name, version = self.recipe["id"], self.recipe["packageHash"]
            header = f"QCUTAE1 {name} {version} {128 + len(end)}".encode("ascii")
            (self.root / (name + ".qcae")).write_bytes(header.ljust(127) + b"\n" + end)
            self.probe_failure(name)

    @unittest.skipUnless(sys.platform == "darwin", "Requires bundled graph lookup")
    def test_matching_private_graph_override_and_fallback(self):
        self.plane().write_bytes(synthetic_plane())
        self.binary = shutil.copy2(self.binary, self.root / "qcut-transition-host")
        bundle = self.root / "transition-graphs"
        private = self.root / "Library/Application Support/QCut/TransitionMedia/v1"
        compile_pack(self.recipe, None, bundle)
        self.env = {"HOME": str(self.root)}
        bare = self.midpoint()
        local = compile_pack(self.recipe, self.root, private)
        imported = self.midpoint()
        self.assertTrue(np.any(bare != imported))
        self.env["QCUT_TRANSITION_MEDIA_ROOT"] = str(bundle)
        np.testing.assert_array_equal(self.midpoint(), bare)
        self.env = {"HOME": str(self.root)}
        good = local.read_bytes()
        for offset in (128, -1):
            corrupt = bytearray(good)
            corrupt[offset] ^= 1
            local.write_bytes(corrupt)
            np.testing.assert_array_equal(self.midpoint(), bare)
