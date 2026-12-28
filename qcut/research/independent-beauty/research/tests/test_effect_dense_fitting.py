import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import Mock, patch

import numpy as np

from effect_dense_fitting import (
    ASSET, EMPTY, VERTICES, DenseCapture, dense_landmarks,
    dense_packet, load_dense, run, vertex_normals,
)


def subject():
    i = np.arange(106, dtype=np.float32)
    return {"algorithm_size": (480, 640), "camera_points": np.column_stack((i, i % 7)),
            "vertices": np.zeros((174, 2), np.float32)}


def triangle():
    points = np.zeros((VERTICES, 3), np.float32)
    points[1, 0] = 2
    points[2, 1] = 1
    points[3, 2] = 8
    return points, np.array([[0, 1, 2], [0, 2, 3]], np.int32)


class DenseFittingAssetTests(unittest.TestCase):
    def test_bad_assets_never_reach_numpy(self):
        with TemporaryDirectory() as folder, patch("effect_dense_fitting.np.load") as load:
            directory = Path(folder)
            target = directory / ASSET
            for path in (Path("."), directory, directory / "missing"):
                with self.assertRaisesRegex(ValueError, "asset"):
                    load_dense(folder=path)
            target.write_bytes(b"truncated")
            with self.assertRaisesRegex(ValueError, "asset"):
                load_dense(folder=directory)
            target.write_bytes(bytes(2820413))
            with self.assertRaisesRegex(ValueError, "integrity"):
                load_dense(folder=directory)
            link = directory / "alias"
            link.symlink_to(directory, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, "asset"):
                load_dense(folder=link)
            load.assert_not_called()

    def test_reject_invalid_capture_flags(self):
        flags = ["--managed-frames", "--detail-models", "/a", "--effect-models", "/b"]
        with patch("effect_dense_fitting.load_dense") as load:
            for suffix in ([], ["--fitting-models", "/c"], ["--dense-models", "/c", "--eye-surface"],
                           ["--mesh-models", "/d", "--face-camera", "--dense-models", "/c"]):
                with self.assertRaisesRegex(ValueError, "capture"):
                    run(arguments=["480", "640", "/tmp", *flags, *suffix], source=None, sink=None)
            load.assert_not_called()


class DenseMathTests(unittest.TestCase):
    def test_canonical_half_texel_precedes_inverse_warp(self):
        points = subject()["camera_points"]
        mean = points * 2 + 5
        model = SimpleNamespace(mean=mean, layers=[
            (np.zeros((1, 212), np.float32), np.array([-1], np.float32)),
            (np.ones((1, 1), np.float32), np.zeros(1, np.float32)),
            (np.ones((442, 1), np.float32), np.zeros(442, np.float32)),
        ])
        result = dense_landmarks(model=model, points=points)
        self.assertEqual(result.shape, (221, 2))
        np.testing.assert_allclose(result, (128.5 - 5) / 2, atol=1e-4)

    def test_equal_face_normal_weight_and_isolated_vertex(self):
        points, triangles = triangle()
        result = vertex_normals(vertices=points, triangles=triangles)
        np.testing.assert_allclose(result[0], np.array([1, 0, 1]) / np.sqrt(2), atol=1e-6)
        np.testing.assert_equal(result[-1], [0, 0, 0])
        self.assertTrue(np.isfinite(result).all())

    def test_projection_uses_height_and_object_space_depth(self):
        points, triangles = triangle()
        for size in ((320, 640), (640, 320)):
            packet = dense_packet(vertices=points, pose=np.array([0, 0, 0, 0, 0, -10]),
                                  size=size, triangles=triangles)
            self.assertEqual(len(packet), VERTICES * 8 * 4)
            data = np.frombuffer(packet, "<f4").reshape(VERTICES, 8)
            self.assertAlmostEqual(data[1, 0], -4 * size[1] / size[0])
            self.assertAlmostEqual(data[2, 1], -2)
            self.assertAlmostEqual(data[3, 3], 2)
            self.assertAlmostEqual(data[3, 7], 1)
            self.assertAlmostEqual(data[1, 7], 0)
            np.testing.assert_equal(data[3, 4:7], [-1, 0, 0])

    def test_invalid_projection_is_never_published(self):
        points, triangles = triangle()
        with self.assertRaisesRegex(ValueError, "projection"):
            dense_packet(vertices=points, pose=np.zeros(6), triangles=triangles, size=(480, 640))
        with self.assertRaisesRegex(ValueError, "depth"):
            dense_packet(vertices=points * 0, pose=np.zeros(6), triangles=triangles, size=(480, 640))


class DenseCaptureTests(unittest.TestCase):
    def test_loss_reset_and_invalid_measurements_clear_both_streams(self):
        points, triangles = triangle()
        detect = Mock()
        item = subject()
        detect.side_effect = [[item], [], [item], [item]]
        capture = DenseCapture(detect=detect, model=SimpleNamespace(triangles=triangles), eyes=True)
        valid = {"vertices": points, "pose": np.array([0, 0, 0, 0, 0, -10])}
        with patch("effect_dense_fitting.dense_landmarks"), patch(
            "effect_dense_fitting.solve", side_effect=[valid, np.linalg.LinAlgError(), valid]
        ):
            first = capture(rgba=None)
            self.assertGreater(len(first), len(EMPTY))
            self.assertEqual(np.frombuffer(first[len(EMPTY):], "<f4")[0], 1)
            self.assertEqual(capture(rgba=None), bytes(len(first)))
            self.assertEqual(capture(rgba=None), bytes(len(first)))
            capture.reset()
            detect.reset.assert_called_once()
            self.assertEqual(capture(rgba=None), first)

    def test_degenerate_camera_points_return_absent_primary(self):
        item = subject()
        item["camera_points"].fill(3)
        capture = DenseCapture(detect=Mock(return_value=[item]), model=None)
        self.assertEqual(capture(rgba=None), EMPTY)
