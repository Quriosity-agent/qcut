"""Synthetic fluid mesh and texture checks. No private package is needed."""

import struct
import tempfile
import unittest
from pathlib import Path

from test_ae_media import np


@unittest.skipIf(np is None, "Requires NumPy")
class PeelImportTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.folder = self.root / "AmazingFeature/effects/LumiVAT"
        (self.folder / "model").mkdir(parents=True)
        (self.folder / "texture").mkdir()
        self.mesh = self.folder / "model/disintegrate_mesh.model"
        data = self.buffer(554799)
        count = 9540
        struct.pack_into("<I", data, 217, count * 14)
        vertices = np.frombuffer(data, "<f4", count * 14, offset=221).reshape(count, 14)
        vertices[:, 4] = 1
        y, x = np.divmod(np.arange(count), 1024)
        vertices[:, 10] = (x + .5) / 1024
        vertices[:, 11] = 1 - (y + .5) / 830
        indices = np.frombuffer(data, "<u2", count, offset=221 + 56 * count + 1129)
        indices[:] = np.arange(count)
        self.mesh.write_bytes(data)

    @staticmethod
    def buffer(size):
        tag = b"%SerializedFormat%@\n"
        return bytearray(tag).ljust(size, b"\0")

    def atlas(self, name, texels):
        height, width, channels = texels.shape
        offset = 716 if name == "lookup" else 710
        data = self.buffer(offset) + b"floattexture"
        data += struct.pack("<4I", texels.nbytes, width, height, 1 if channels == 3 else 3)
        path = self.folder / "texture" / f"disintegrate_{name}.texture"
        path.write_bytes(data + texels.tobytes())

    def test_paired_coordinates_and_pose_stride(self):
        from import_ae_peel import peel_frames

        table = np.zeros((830, 1024, 4), dtype="<f2")
        table[10, 0, 1] = .75
        self.atlas("lookup", table)
        position = np.zeros((179, 512, 3), dtype="<f2")
        position[0, 1] = [.5, .125, .25]
        self.atlas("pos", position)
        self.atlas("rot", np.zeros((179, 512, 4), dtype="<f2"))
        self.atlas("col", np.zeros((179, 512, 4), dtype="<f2"))
        poses = peel_frames(self.root)
        first, second = next(poses), next(poses)
        self.assertEqual(first.shape, (3178, 24, 4))
        self.assertEqual(first.view("<f4")[0, 0, 0], 0)
        np.testing.assert_array_equal(second.view("<f4")[0, :6, 0], [-.5, .125, .25, 0, 1, 0])
        table[0, 0, 2] = 1
        self.atlas("lookup", table)
        with self.assertRaisesRegex(ValueError, "outside"):
            next(peel_frames(self.root))
        table[0, 0, 2] = np.nan
        self.atlas("lookup", table)
        with self.assertRaisesRegex(ValueError, "Nonfinite"):
            next(peel_frames(self.root))

    def test_rotated_tangent_and_parallel_normals(self):
        from import_ae_peel import peel_frames

        lookup = np.zeros((830, 1024, 4), dtype="<f2")
        lookup[0, :4, 0] = np.arange(4) / 512
        self.atlas("lookup", lookup)
        self.atlas("pos", np.zeros((179, 512, 3), dtype="<f2"))
        rotation = np.zeros((179, 512, 4), dtype="<f2")
        self.atlas("col", rotation)
        rotation[0, 0] = [2 ** -.5, 0, 0, 2 ** -.5]
        rotation[0, 1] = [0, 0, 0, 1]
        rotation[0, 2] = [0, 2 ** -.5, 0, 2 ** -.5]
        rotation[0, 3] = [1, 0, 0, 0]
        self.atlas("rot", rotation)
        poses = peel_frames(self.root, material=True)
        pose = next(poses)
        self.assertEqual(pose.shape, (3178, 33, 4))
        vertices = pose.view("<f4").reshape(-1, 11)
        vertex = vertices[0]
        np.testing.assert_allclose(vertex[3:6], [0, 0, 1], atol=.001)
        np.testing.assert_allclose(vertex[8:11], [-1, 0, 0], atol=.001)
        for frame in (vertices, next(poses).view("<f4").reshape(-1, 11)):
            normals, tangents = frame[:, 3:6], frame[:, 8:11]
            np.testing.assert_allclose(np.linalg.norm(tangents, axis=1), 1, atol=1e-6)
            np.testing.assert_allclose(np.sum(normals * tangents, axis=1), 0, atol=1e-6)

    def test_external_normal_texture_alias(self):
        from import_ae_peel import normal_texture

        self.assertIsNone(normal_texture(self.root))
        path = self.folder / "texture/Fabric_006_NORM.jpg"
        path.symlink_to(self.mesh)
        with self.assertRaisesRegex(ValueError, "path"):
            normal_texture(self.root)

    def test_invalid_vertex_address_and_truncation(self):
        from import_ae_peel import peel_frames

        data = bytearray(self.mesh.read_bytes())
        struct.pack_into("<f", data, 221 + 40, 1)
        self.mesh.write_bytes(data)
        with self.assertRaisesRegex(ValueError, "footprint"):
            next(peel_frames(self.root))
        self.mesh.write_bytes(data[:-1])
        with self.assertRaisesRegex(ValueError, "layout"):
            next(peel_frames(self.root))

    def test_external_model_alias(self):
        from import_ae_peel import peel_frames

        target = self.mesh.rename(self.root / "aliased.model")
        self.mesh.symlink_to(target)
        with self.assertRaisesRegex(ValueError, "path"):
            next(peel_frames(self.root))
