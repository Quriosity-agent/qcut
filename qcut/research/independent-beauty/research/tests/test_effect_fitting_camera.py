import unittest
from unittest.mock import Mock, patch

import numpy as np

from effect_fitting import VERTICES
from effect_fitting_camera import CameraFitting, run


def subject(identifier):
    return {
        "identifier": identifier, "camera_points": np.ones((106, 2), np.float32),
        "algorithm_size": (480, 640), "faces": np.full((1, 106, 2), 0.5, np.float32),
        "metadata": {"yaw": [0], "pitch": [0]}, "rolls": [0],
    }


class Camera:
    def __init__(self):
        self.reset()

    def reset(self):
        self.frame = 0

    def __call__(self, *, points=None, algorithm_size=None):
        if points is None:
            self.reset()
            return
        self.frame += 1
        return np.r_[np.eye(3).flatten(), self.frame, 0, -10]


class FittedCameraTests(unittest.TestCase):
    def test_promoted_camera_keeps_its_history_across_one_surface_solve(self):
        a, b = subject(1), subject(2)
        detect = Mock(side_effect=[[a, b], [b], [], [a]])
        camera = CameraFitting(detect=detect, model=None, width=480, height=640, camera=Camera())
        surface = bytes([1]) * (VERTICES * 16)
        with patch.object(camera, "solve", return_value=surface) as solve:
            first = camera(rgba=None)
            second = camera(rgba=None)
            self.assertEqual(solve.call_count, 2)
            self.assertIs(solve.call_args.kwargs["subject"], b)
            self.assertEqual(np.frombuffer(first, "<f4")[225], 1)
            self.assertEqual(np.frombuffer(second, "<f4")[225], 2)
            self.assertEqual(second[228 * 4:], surface)
            self.assertEqual(camera(rgba=None), bytes(len(first)))
            camera.reset()
            detect.reset.assert_called_once()
            self.assertEqual(camera(rgba=None), first)
        self.assertEqual(detect.call_count, 4)

    def test_failed_fit_does_not_erase_valid_camera(self):
        camera = CameraFitting(detect=Mock(return_value=[subject(1)]), model=None,
                               width=480, height=640, camera=Camera())
        with patch.object(camera, "solve", side_effect=np.linalg.LinAlgError()):
            data = camera(rgba=None)
        self.assertTrue(np.frombuffer(data, "<f4")[0])
        self.assertEqual(data[228 * 4:], bytes(VERTICES * 16))
        self.assertIsNone(camera.state)

    def test_three_fits_keep_identity_and_mask_all_published_faces(self):
        people = [dict(subject(i), vertices=np.full((248, 2), i + 1, np.float32)) for i in range(4)]
        detect = Mock(side_effect=[people, [people[2], people[3]], [], [people[2]]])
        camera = CameraFitting(detect=detect, model=None, width=480, height=640, camera=Camera(), crowd=True)
        seen = []

        def solve(*, subject):
            identifier = subject["identifier"]
            seen.append((identifier, camera.state))
            camera.state = (identifier,)
            if identifier == 1:
                raise ValueError("invalid points")
            return bytes([identifier + 1]) * (VERTICES * 16)

        with patch.object(camera, "solve", side_effect=solve):
            packet = camera(rgba=None)
            start, stride = 3 * 228 * 4, VERTICES * 16
            self.assertEqual(len(packet), start + 3 * stride + (5 * 248 * 2 + 1) * 4)
            self.assertEqual([packet[start + i * stride] for i in range(3)], [1, 0, 3])
            self.assertEqual(np.frombuffer(packet[start + 3 * stride:], "<f4")[0], 4)
            camera(rgba=None)
            self.assertEqual(seen[-2:], [(2, (2,)), (3, None)])
            self.assertEqual(camera(rgba=None), bytes(len(packet)))
            camera(rgba=None)
            self.assertEqual(seen[-1], (2, None))
            camera.reset()
            self.assertEqual(camera.surfaces, {})

    def test_camera_flags_reject_other_scene_modes(self):
        base = ["480", "640", "/runtime", "--managed-frames", "--detail-models", "/a",
                "--effect-models", "/b", "--mesh-models", "/c", "--fitting-models", "/d"]
        with patch("effect_fitting_camera.load_basis") as load:
            for extra in [[], ["--eye-surface"], ["--face-camera", "--scene-camera", "sprite"]]:
                with self.assertRaisesRegex(ValueError, "capture"):
                    run(arguments=base + extra, source=None, sink=None)
            load.assert_not_called()
