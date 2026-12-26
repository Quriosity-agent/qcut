import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_face_camera import CALIBRATION, FaceCamera, load_camera


class FaceCameraTest(unittest.TestCase):
    def setUp(self):
        # Synthetic non-coplanar supports. A private calibration is never a test fixture.
        self.indices = np.arange(51, dtype="<i4")
        self.xyz = np.random.default_rng(31).uniform(-1, 1, (51, 3)).astype("<f4")
        self.pose = FaceCamera(width=720, height=960, indices=self.indices, xyz=self.xyz)
        self.points = np.zeros((106, 2), np.float32)
        projected = 1280 * self.xyz[:, :2] * [1, -1] / (16 - self.xyz[:, 2:])
        center = projected[[22, 25, 31, 37]].mean(0)
        self.points[self.indices] = (projected - center) / 1.1 + center + [360, 480]

    def test_perspective_and_coordinate_convention(self):
        position = np.zeros(3)
        for _ in range(5):
            result = self.pose(points=self.points)
            self.assertEqual(result.dtype, np.float32)
            rotation = result[:9].reshape(3, 3)
            np.testing.assert_allclose(rotation.T @ rotation, np.eye(3), atol=1e-6)
            self.assertAlmostEqual(float(np.linalg.det(rotation)), 1.0, places=5)
            self.assertGreater(result[0], .99)
            self.assertGreater(result[4], .99)
            delta = np.array([.1, 0, -16]) - position
            scale = np.array([.01, .01, 1])
            position += delta * (1 - np.exp(-np.sqrt(np.abs(delta) / scale)))
            np.testing.assert_allclose(result[9:], position, atol=1e-5)

    def test_acquisition_tracking_and_loss(self):
        import cv2

        with patch.object(cv2, "solvePnP", wraps=cv2.solvePnP) as update:
            first = self.pose(points=self.points)
            self.pose(points=self.points)
            self.pose(points=self.points)
            self.assertEqual([len(call.args[0]) for call in update.call_args_list], [5, 51, 11])
            seed = update.call_args_list[0]
            self.assertEqual(seed.kwargs["flags"], cv2.SOLVEPNP_EPNP)
            np.testing.assert_equal(seed.args[0], self.xyz[[39, 43, 29, 3, 27]])
            self.assertIsNone(self.pose(points=None))
            np.testing.assert_equal(self.pose(points=self.points), first)
            self.assertEqual(len(update.call_args.args[0]), 5)

    def test_seed_ignores_outliers_without_refitting(self):
        import cv2

        noisy = self.points.copy()
        noisy[[0, 1, 2, 4, 5]] += [30, -40]
        baseline = self.pose(points=self.points)
        self.pose.reset()
        with patch.object(cv2, "solvePnP", wraps=cv2.solvePnP) as solve:
            np.testing.assert_equal(self.pose(points=noisy), baseline)
            self.assertGreater(solve.call_count, 1)
            self.assertTrue(all(len(call.args[0]) == 5 for call in solve.call_args_list))

    def test_scene_geometry_is_truncated_before_tracking_and_does_not_mutate_calibration(self):
        original = self.xyz.copy()
        camera = FaceCamera(width=480, height=640, indices=self.indices,
                            xyz=self.xyz, scene="sprite")
        expected = np.trunc(original * np.float32(3.5) * 10000) / 10000
        np.testing.assert_array_equal(self.xyz, original)
        np.testing.assert_array_equal(self.pose.xyz, original)
        np.testing.assert_array_equal(camera.xyz, expected)
        self.assertEqual(camera.xyz.dtype, np.dtype("float32"))
        self.assertTrue(any(not np.allclose(a, b) for a, b in zip(camera.xyz, original * 3.5)))
        self.assertEqual(camera.camera[0, 0], 1280)
        self.assertFalse(np.shares_memory(camera.xyz, self.xyz))
        for row in camera.track_xyz:
            self.assertTrue(np.any(np.all(expected == row, axis=1)))

    def test_sixty_degree_vertical_scene_scales_focal_length_with_aspect(self):
        for width, height, fx, fy in [
                (480, 640, 831.3844604492188, 831.3843994140625),
                (1080, 1920, 1108.5125732421875, 1108.5125732421875),
                (1920, 1080, 350.74029541015625, 350.74029541015625)]:
            rig = FaceCamera(width=width, height=height, indices=self.indices,
                             xyz=self.xyz, scene="vertical")
            np.testing.assert_array_equal(rig.camera,
                                          [[fx, 0, 360], [0, fy, 360 * height / width], [0, 0, 1]])
        with self.assertRaisesRegex(ValueError, "projection"):
            FaceCamera(width=720, height=960, indices=self.indices, xyz=self.xyz, scene="unknown")

    def test_bad_measurements_clear_history(self):
        self.pose(points=self.points)
        self.assertIsNone(self.pose(points=self.points * 0))
        self.assertIsNone(self.pose.guess)
        with patch("cv2.solvePnP", return_value=(False, None, None)):
            self.assertIsNone(self.pose(points=self.points))
        self.assertIsNotNone(self.pose(points=self.points))
        for points in (self.points[:105], np.full_like(self.points, np.inf)):
            with self.assertRaises(ValueError):
                self.pose(points=points)

    def test_resolution_invariance(self):
        other = FaceCamera(width=1440, height=1920, indices=self.indices, xyz=self.xyz)
        for _ in range(4):
            np.testing.assert_equal(other(points=self.points * 2), self.pose(points=self.points))

    def test_algorithm_points_round_via_normalized_bottom_up_coordinates(self):
        raw = np.zeros((106, 2), np.float32)
        raw[self.indices] = self.points[self.indices] / np.float32(4.2)
        scaled = raw[self.indices] * np.float32([1 / 168, 1 / 224])
        scaled[:, 1] = 1 - (224 - raw[self.indices, 1]) * np.float32(1 / 224)
        scaled *= np.float32([720, 960])
        pivot = scaled[[22, 25, 31, 37]].mean(axis=0)
        expected = np.float32((scaled - pivot).astype(np.float64) * 1.1 + pivot)
        with patch.object(self.pose, "_solve", return_value=np.zeros(12)) as solve:
            self.pose(points=raw, algorithm_size=(168, 224))
            np.testing.assert_array_equal(solve.call_args.kwargs["image"], expected)
        for bad in [(0, 64), (100,), (168, np.nan), (4097, 1)]:
            with self.assertRaises(ValueError):
                self.pose(points=raw, algorithm_size=bad)

    def test_rejects_untrusted_geometry(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            path = root / CALIBRATION
            for data in (b"bad", b"x" * 4097):
                path.write_bytes(data)
                with self.assertRaises(ValueError):
                    load_camera(root=root, width=720, height=960)
            np.savez(path, indices=self.indices, xyz=self.xyz)
            with self.assertRaisesRegex(ValueError, "unsupported"):
                load_camera(root=root, width=720, height=960)


if __name__ == "__main__":
    unittest.main()
