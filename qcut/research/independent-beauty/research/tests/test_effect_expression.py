import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

import numpy as np

from body_face_slots import FACE_SLOT_COUNT
from effect_expression import ExpressionCapture, pad_surface, run
from effect_fitting import VERTICES, load_basis
from effect_iris import EffectIris, pupil_packet
from facefitting1256_geometry import landmark_basis
from facefitting1256_solver import fit_frame


def subject():
    t = np.arange(106, dtype=np.float32)
    return {
        "camera_points": np.column_stack([t, t % 4]), "algorithm_size": (360, 640),
        "identifier": 23, "vertices": np.ones((248, 2), np.float32),
        "eyelids": np.full((174, 2), 2, np.float32),
        "pupils": np.full((78, 3), .75, np.float32),
    }


class ExpressionTests(unittest.TestCase):
    def test_empty_is_stable_across_both_surface_families_and_loss(self):
        pose = np.array([0., 0., 0., 0., 0., -30.])
        for modes, count in ((59, 1427), (70, VERTICES)):
            with self.subTest(count=count):
                detect = Mock(side_effect=[[subject()], None])
                capture = ExpressionCapture(detect=detect, model={"basis": np.zeros((modes, count, 3), np.float32)})
                self.assertEqual(len(capture.neutral), modes)
                with patch("effect_fitting.initial_state", return_value=(capture.neutral, pose)), \
                        patch("effect_fitting.landmark_basis"), \
                        patch("effect_fitting.fit_frame", return_value=(capture.neutral, pose, [])):
                    packet = np.frombuffer(capture(rgba=None), "<f4")
                surface = 1 + FACE_SLOT_COUNT * (248 * 2 + 1)
                eyes = surface + VERTICES * 4
                pupils = eyes + 1 + FACE_SLOT_COUNT * 174 * 2
                self.assertEqual(len(packet), pupils + FACE_SLOT_COUNT * 78 * 3 + 12)
                np.testing.assert_array_equal(packet[surface + 3:surface + count * 4:4], 30)
                np.testing.assert_array_equal(packet[surface + count * 4 + 3:eyes:4], 1)
                self.assertEqual(packet[eyes], 1)
                np.testing.assert_array_equal(packet[eyes+1:eyes+349], 2)
                np.testing.assert_array_equal(packet[pupils:pupils+234], .75)
                self.assertTrue(np.any(packet[-12:]))
                self.assertEqual(capture(rgba=None), bytes(packet.nbytes))
                self.assertIsNone(capture.state)
                capture.reset()
                detect.reset.assert_called_once_with()

    def test_promotes_an_already_tracked_peer_in_both_camera_projections(self):
        class Camera:
            def __init__(self, offset):
                self.offset = offset
                self.reset()

            def reset(self):
                self.frames = 0

            def __call__(self, *, points, algorithm_size=None):
                if points is None:
                    self.reset()
                    return None
                self.frames += 1
                return np.full(12, self.offset + self.frames, np.float32)

        def face(identifier, size=(360, 640)):
            return {
                **subject(), "identifier": identifier, "algorithm_size": size,
                "faces": np.zeros((1, 106, 2), np.float32), "rolls": [0.],
                "metadata": {"yaw": [0.], "pitch": [0.]},
            }

        primary, peer = face(9), face(18)
        detect = Mock(side_effect=[
            [primary], [primary, peer], [primary, peer], [peer], [peer, primary],
            [primary], [face(9, (640, 360))], None, [primary], [primary],
        ])
        capture = ExpressionCapture(detect=detect, model=None, camera=Camera(0),
                                    overlay=Camera(10), width=1080, height=1920)
        pose = np.array([0., 0., 0., 0., 0., -30.])

        def solve(*, subject):
            capture.state = ((subject["identifier"], subject["algorithm_size"]), capture.neutral, pose)
            return bytes(VERTICES * 16)

        def read(frames):
            payload = capture(rgba=None)
            self.assertEqual(len(payload), len(capture.empty))
            cameras = np.frombuffer(payload, "<f4")[-2 * 228:].reshape(2, 228)
            np.testing.assert_array_equal(cameras[:, 0], 1)
            np.testing.assert_array_equal(cameras[0, -12:], frames)
            np.testing.assert_array_equal(cameras[1, -12:], frames + 10)

        with patch.object(capture, "solve", side_effect=solve):
            for frames in (1, 2, 3, 3, 4, 2, 1):
                read(frames)
            self.assertEqual(capture(rgba=None), capture.empty)
            read(1)
            capture.reset()
            read(1)

    def test_rejects_partial_packets_before_drawing(self):
        for bad in (b"", bytes(1427 * 16 - 1), bytes(1463 * 16)):
            with self.assertRaises(ValueError):
                pad_surface(surface=bad)
        for pupils in (np.zeros((77, 3), np.float32), np.zeros((78, 3), np.float64),
                       np.full((78, 3), np.nan, np.float32), np.full((78, 3), -1, np.float32)):
            with self.assertRaises(ValueError):
                pupil_packet([{"pupils": pupils}])
        with self.assertRaises(ValueError):
            pupil_packet([subject()] * (FACE_SLOT_COUNT + 1))

    def test_keeps_inactive_pupils_clear(self):
        packet = np.frombuffer(pupil_packet([subject(), subject()]), "<f4").reshape(FACE_SLOT_COUNT, 78, 3)
        np.testing.assert_array_equal(packet[:2], .75)
        np.testing.assert_array_equal(packet[2:], 0)
        self.assertEqual(pupil_packet(None), bytes(packet.nbytes))

    def test_rejects_mixed_landmark_and_vertex_counts(self):
        with self.assertRaisesRegex(ValueError, "layout"):
            landmark_basis(model={"basis": np.zeros((70, 1427, 3)), "weights": np.ones(66)},
                           coefficients=None, pose=None)
        with self.assertRaisesRegex(ValueError, "system"):
            fit_frame(model={"weights": np.ones(66)}, basis=np.zeros((70, 68, 3)), points=None,
                      pose=None, coefficients=np.ones(70), size=(360, 640))

    def test_no_model_loading_for_untrusted_or_unsupported_inputs(self):
        with TemporaryDirectory() as tmp, patch("effect_fitting.np.load") as loader:
            root = Path(tmp)
            with self.assertRaisesRegex(ValueError, "iris"):
                EffectIris(root=root)
            (root / "effect-expression-v1.npz").write_bytes(bytes(467916))
            with self.assertRaisesRegex(ValueError, "integrity"):
                load_basis(folder=root, expression=True)
            with self.assertRaisesRegex(ValueError, "asset"):
                load_basis(folder=root)
            loader.assert_not_called()
        with self.assertRaisesRegex(ValueError, "capture"):
            run(arguments=["360", "640", "invalid", "--managed-frames"], source=None, sink=None)


if __name__ == "__main__":
    unittest.main()
