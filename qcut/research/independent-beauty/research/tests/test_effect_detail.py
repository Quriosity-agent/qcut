import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from alignment_sampling import signed_input
from alignment_temporal import update
from effect_detail import DetailModel, MODEL_FILENAME, detail_packet
from effect_face_worker import reader
from extra_sampling import initialize_extra, update_extra


def landmarks():
    coords = np.arange(106, dtype=np.float32)
    return np.stack((40 + coords % 11 * 16, 40 + coords // 11 * 16), axis=1)


class DetailTest(unittest.TestCase):
    def test_private_pack_missing_incomplete_or_replaced(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            model = root / MODEL_FILENAME
            for data in (None, b"missing", bytes(2728010)):
                if data is not None:
                    model.write_bytes(data)
                with self.assertRaises(ValueError):
                    DetailModel(root=root, folder=root)
            model.unlink()
            model.symlink_to(root / "redirect")
            with self.assertRaises(ValueError):
                DetailModel(root=root, folder=root)

    def test_sampler_accepts_square_detail_only_and_keeps_signed_bgr(self):
        frame = np.full((256, 256, 4), [255, 0, 34, 128], np.uint8)
        opts = dict(frame=frame, forward=np.eye(2, 3, dtype=np.float32), profile="ordinary")
        tensor = signed_input(**opts, size=(256, 256))
        self.assertEqual(tensor.dtype, np.int16)
        self.assertEqual(tensor.shape, (1, 256, 256, 3))
        np.testing.assert_array_equal(tensor[0, 255, 255], [-94, -128, 127])
        for invalid in ((256, 160), (161, 161), (257, 257), (256., 256), (False, 2)):
            with self.assertRaises(ValueError):
                signed_input(**opts, size=invalid)

    def test_correction_enters_the_published_points_only(self):
        model = DetailModel.__new__(DetailModel)
        primary = landmarks()
        raw = np.zeros((1, 1, 1, 480), np.float32)
        offsets = np.full_like(primary, [1, 2])
        model.session = Mock()
        model.session.run.return_value = raw, offsets
        model.part = primary.copy()
        model.target = primary.copy()
        state = initialize_extra(seed=primary, size=(256, 256))
        args = dict(frame=np.zeros((256, 256, 4), np.uint8), primary=primary, state=state)
        history, published, shifted = model.refine(**args)
        np.testing.assert_allclose(history, primary, atol=.001)
        self.assertTrue(np.all(published < primary))
        self.assertFalse(shifted.last73.first)
        self.assertTrue(state.last73.first)
        np.testing.assert_array_equal(primary, landmarks())
        model.session.run.return_value = raw, offsets[:105]
        with self.assertRaises(ValueError):
            model.refine(**args)
        model.session.run.return_value = np.full_like(raw, np.nan), offsets
        with self.assertRaises(ValueError):
            model.refine(**args)

    def test_each_track_advances_the_inner_filter_twice(self):
        seed = landmarks()
        state = initialize_extra(seed=seed, size=(360, 640))
        outer, inner = state.first33, state.last73
        for delta in (1, 4, -3):
            current = seed + np.float32(delta)
            first, outer = update(state=outer, points=current[:33], optimized=False)
            for _ in range(2):
                last, inner = update(state=inner, points=current[33:], optimized=False)
            published, state = update_extra(state=state, points=current)
            np.testing.assert_array_equal(published, np.vstack((first, last)))

    def test_off_canvas_box_preserves_point_history_and_far_extent(self):
        points = landmarks()
        points[0] = [-7, -2]
        points[-1] = [320.4, 160.8]
        original = points.copy()
        face = dict(camera_points=points, algorithm_size=(256, 256))
        rows = np.frombuffer(detail_packet([face] * 5), "<f4").reshape(-1, 5)
        np.testing.assert_array_equal(rows, np.tile([0, 72/256, 320/256, 184/256, 0], (5, 1)))
        np.testing.assert_array_equal(points, original)
        self.assertEqual(detail_packet(None), bytes(100))
        with self.assertRaises(ValueError):
            detail_packet([face] * 6)

    @patch("effect_detail.DetailModel")
    def test_rejects_an_incompatible_capture_before_opening_a_model(self, model):
        with self.assertRaises(ValueError):
            reader(root=Path("."), width=320, height=320, model_root=Path("."), detail_root=Path("."))
        model.assert_not_called()


if __name__ == "__main__":
    unittest.main()
