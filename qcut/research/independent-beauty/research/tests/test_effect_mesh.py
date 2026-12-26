import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from alignment_temporal import update
from effect_face_worker import reader
from effect_mesh import CALIBRATION, calibration, filter_arcs, mesh_packet, seed_mesh


class MeshTest(unittest.TestCase):
    def test_missing_replaced_truncated_or_redirected_calibration(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            file = root / CALIBRATION
            for payload in (None, b"x", bytes(1072), bytes(1073)):
                if payload:
                    file.write_bytes(payload)
                with self.assertRaises(ValueError):
                    calibration(folder=root)
            file.rename(root / "other")
            file.symlink_to(root / "other")
            with self.assertRaises(ValueError):
                calibration(folder=root)

    def test_incompatible_capture_rejected_before_loading_models(self):
        with self.assertRaisesRegex(ValueError, "requires detail"):
            reader(root=Path("."), width=360, height=640, model_root=Path("."),
                   lumi=True, timeline=True, multi_face=True, mesh_root=Path("."))

    def test_arc_weights_are_per_axis_and_do_not_change_filter_history(self):
        size = (360, 640)
        state = seed_mesh(primary=None, size=size).features
        points = np.zeros((70, 2), np.float32)
        points[:7] = [.25, .75]
        points[0] = [.8, .3]
        points[7:13] = [5, .3]
        points[13:20] = [.3, -5]
        raw, _ = update(points=points, state=state, optimized=False)
        got, saved = filter_arcs(state=state, points=points, size=size)
        np.testing.assert_array_equal(saved.current, raw)
        np.testing.assert_array_equal(got[:7], raw[:7] * raw[:7].mean(axis=0))
        np.testing.assert_array_equal(got[7:], raw[7:])

    def test_slot_reuse_preserves_only_the_uncorrected_arc_positions(self):
        size = (640, 360)
        last = np.full((70, 2), [100, 110], np.float32)
        state = seed_mesh(primary=None, size=size, seed=last).features
        self.assertTrue(state.first)
        self.assertEqual(state.delta.size, 0)
        self.assertFalse(np.shares_memory(last, state.current))
        np.testing.assert_array_equal(state.current, last)
        _, moved = filter_arcs(state=state, points=last + 3, size=size)
        np.testing.assert_array_equal(moved.delta, np.full_like(last, 3))
        fresh = seed_mesh(primary=None, size=size).features
        self.assertFalse(fresh.current.any())
        with self.assertRaises(ValueError):
            seed_mesh(primary=None, size=size, seed=last[:-1])

    def test_mesh_packet_preserves_subpixels_and_emits_only_the_first_published_face(self):
        self.assertEqual(mesh_packet(None), bytes(1988))
        self.assertEqual(mesh_packet([]), bytes(1988))
        points = np.arange(496, dtype=np.float32).reshape(248, 2) - 12.25
        row = mesh_packet([{"vertices": points}, {"vertices": points + 100}])
        self.assertEqual(len(row), 1988)
        np.testing.assert_array_equal(np.frombuffer(row, "<f4"), np.r_[1, points.ravel()])
        for bad in (None, points[:-1], points.astype(np.float64), points + 65536,
                    np.full_like(points, np.inf), np.full_like(points, np.nan)):
            with self.assertRaises(ValueError):
                mesh_packet([{"vertices": bad}])


if __name__ == "__main__":
    unittest.main()
