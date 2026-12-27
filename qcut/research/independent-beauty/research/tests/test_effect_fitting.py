import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

import numpy as np

from body_face_slots import FACE_SLOT_COUNT
from effect_fitting import ASSET, FittedSurface, VERTICES, load_basis, project_surface, run


def face(*, identifier, gap=1, size=(480, 640)):
    vertices = np.zeros((248, 2), dtype=np.float32)
    vertices[192, 1] = -10
    vertices[225, 1] = gap
    vertices[240, 1] = gap + 10
    t = np.arange(106, dtype=np.float32)
    return {"vertices": vertices, "identifier": identifier, "camera_points": np.column_stack((t, t % 3)),
            "algorithm_size": size}


def clip_bytes():
    return np.ones((VERTICES, 4), dtype="<f4").tobytes()


class FittedAssetTests(unittest.TestCase):
    def test_invalid_location_or_size_never_loads_numpy(self):
        with TemporaryDirectory() as temp, patch("effect_fitting.np.load") as load:
            root = Path(temp)
            file = root / ASSET
            for target in (Path("."), root, root / "missing"):
                with self.assertRaisesRegex(ValueError, "asset"):
                    load_basis(folder=target)
            file.write_bytes(b"x")
            with self.assertRaisesRegex(ValueError, "asset"):
                load_basis(folder=root)
            file.write_bytes(bytes(525692))
            with self.assertRaisesRegex(ValueError, "integrity"):
                load_basis(folder=root)
            link = root / "link"
            link.symlink_to(root, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, "invalid"):
                load_basis(folder=link)
            file.rename(root / "data")
            file.symlink_to(root / "data")
            with self.assertRaisesRegex(ValueError, "invalid"):
                load_basis(folder=root)
            load.assert_not_called()

    def test_rejects_unpaired_or_misordered_capture_modes(self):
        flags = ["--managed-frames", "--detail-models", "d", "--effect-models", "e",
                 "--mesh-models", "m", "--fitting-models", "f"]
        invalid = ([], flags[:-2], [*flags, "--face-camera"], [*flags[:5], "--eye-surface", *flags[6:]],
                   [*flags[:7], "--mesh-models", "m"], [*flags[1:], "--managed-frames"])
        with patch("effect_fitting.reader") as build:
            for suffix in invalid:
                with self.assertRaisesRegex(ValueError, "capture"):
                    run(arguments=["480", "640", "x", *suffix], source=None, sink=None)
            build.assert_not_called()


class FittedTrackingTests(unittest.TestCase):
    def test_near_plane_and_finite_bounds(self):
        points = np.zeros((VERTICES, 3), dtype=np.float32)
        points[4] = (1, 1, 0)
        pose = np.array([0., 0., 0., 0., 0., -12.])
        clip = project_surface(vertices=points, pose=pose, size=(480, 640))
        self.assertEqual(clip.shape, (1463, 4))
        self.assertEqual(clip.dtype, np.float32)
        np.testing.assert_allclose(clip[4], [-2.665099, -1.9988246, 11.80238, 12], rtol=2e-6)
        swapped = project_surface(vertices=points, pose=pose, size=(640, 480))
        np.testing.assert_array_equal(swapped[4, :2], clip[4, 1::-1])
        for value in (12, 13, -100000):
            points[4, 2] = value
            with self.assertRaisesRegex(ValueError, "projection"):
                project_surface(vertices=points, pose=pose, size=(480, 640))

    def test_packet_layout_clears_tracks_and_mouth_history_after_loss(self):
        detector = Mock(side_effect=[[face(identifier=7), face(identifier=3, gap=3)],
                                     [face(identifier=3, gap=2), face(identifier=7, gap=2)],
                                     None, [face(identifier=7, gap=2)]])
        tracker = FittedSurface(detect=detector, model={})
        start = 1 + 248 * 2 * FACE_SLOT_COUNT
        with patch.object(tracker, "solve", return_value=clip_bytes()) as solve:
            for expected in ([0, 1, 0, 0, 0], [1, 0, 0, 0, 0]):
                row = np.frombuffer(tracker(rgba=None), "<f4")
                self.assertEqual(row[0], 2)
                np.testing.assert_array_equal(row[start:start+5], expected)
                self.assertEqual(row[start+5:].tobytes(), clip_bytes())
            tracker.state = (7, None, None)
            self.assertEqual(tracker(rgba=None), bytes((start + 5 + VERTICES * 4) * 4))
            self.assertIsNone(tracker.state)
            self.assertEqual(tracker.opened, {})
            resumed = np.frombuffer(tracker(rgba=None), "<f4")
            self.assertEqual(resumed[start], 1)
            self.assertEqual([c.kwargs["subject"]["identifier"] for c in solve.call_args_list], [7, 3, 7])
        tracker.reset()
        self.assertFalse(tracker.opened)
        detector.reset.assert_called_once_with()

    def test_camera_is_reinitialized_only_on_track_or_dimensions_change(self):
        model = {"basis": np.broadcast_to(np.float32(0), (70, VERTICES, 3))}
        tracker = FittedSurface(detect=Mock(), model=model)
        pose = np.array([0., 0., 0., 0., 0., -30.])
        with patch("effect_fitting.initial_state", return_value=(tracker.neutral, pose)) as initialize, \
                patch("effect_fitting.landmark_basis") as support, \
                patch("effect_fitting.fit_frame", return_value=(tracker.neutral, pose, [])):
            with np.errstate(invalid="ignore", divide="ignore", over="ignore"):
                for subject in (face(identifier=0), face(identifier=0), face(identifier=7),
                                face(identifier=7, size=(360, 640))):
                    self.assertEqual(len(tracker.solve(subject=subject)), VERTICES * 16)
            self.assertEqual(initialize.call_count, 3)
            self.assertEqual(support.call_count, 4)

    def test_degenerate_points_fail_closed_instead_of_reusing_previous_face(self):
        invalid = face(identifier=2)
        invalid["camera_points"].fill(0)
        tracker = FittedSurface(detect=Mock(return_value=[invalid]), model={})
        tracker.state = (2, None, None)
        self.assertEqual(tracker(rgba=None), tracker.empty)
        self.assertIsNone(tracker.state)


if __name__ == "__main__":
    unittest.main()
