import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import effect_head as head
from effect_head_worker import HeadReader, serve


class HeadTests(unittest.TestCase):
    def setUp(self):
        self.mean = np.random.default_rng(42).random((106, 2), dtype=np.float32)
        self.points = 100 * self.mean + [250, 312]
        self.points = self.points.astype(np.float32)
        self.frame = np.zeros((128, 128, 4), np.uint8)

    def test_affine_rotates_points_into_padded_crop(self):
        points = self.points[:, ::-1] * np.array([1, -1], np.float32)
        matrix = head.head_affine(points=points, mean=self.mean)
        actual = points @ matrix[:, :2].T + matrix[:, 2]
        np.testing.assert_allclose(actual, (self.mean + 1.2) * (128 / 3.4), atol=.0001)

    def test_invalid_transforms_fail_before_sampling(self):
        for points in (self.points[:-1], np.zeros_like(self.points), np.full_like(self.points, np.nan)):
            with self.assertRaises(ValueError):
                head.head_affine(points=points, mean=self.mean)

    def test_bgr_centering_nearest_sample_and_long_hair_boundary(self):
        self.frame[23, 4] = [0, 255, 128, 1]
        matrix = np.array([[1, 0, -.4], [0, 1, -.8]], np.float32)
        session = Mock()
        logits = np.zeros((1, 128, 128, 2), np.int8)
        logits[:, :, :, 0] = -100
        logits[:, :, :, 1] = 100
        session.run.return_value = [logits]
        mask = head.head_alpha(session=session, frame=self.frame, matrix=matrix)
        data = session.run.call_args.args[1]["data"]
        self.assertEqual(data.shape, (1, 128, 128, 3))
        self.assertEqual(data.dtype, np.int8)
        np.testing.assert_array_equal(data[0, 22, 4], [0, 127, -128])
        high = int(mask[0, 0])
        self.assertGreater(high, 250)
        self.assertEqual(mask[-6, 0], high)
        self.assertEqual(mask[-1, 0], int(high * .166667))
        logits[0, -1, 9:, :] = [100, -100]
        self.assertEqual(head.head_alpha(session=session, frame=self.frame, matrix=matrix)[-1, 0], high)
        logits[0, -1, 9] = [-100, 100]
        self.assertEqual(head.head_alpha(session=session, frame=self.frame, matrix=matrix)[-1, 0], int(high * .166667))

    def test_reuse_motion_blend_discontinuity_and_reset(self):
        segment = head.HeadSegment(mean=self.mean, session=None)
        values = [np.full((128, 128), n, np.uint8) for n in [10, 210, 140, 177, 203]]
        with patch.object(head, "head_alpha", side_effect=values) as network:
            def step(identifier):
                return segment.update(frame=self.frame, points=self.points, identifier=identifier)[1][0, 0]
            self.assertEqual(step(0), 10)
            self.assertEqual(step(0), 10)
            self.assertEqual(network.call_count, 1)
            self.points[1, 0] += 1
            self.assertEqual(step(0), 60)
            self.assertEqual(step(1), 140)
            self.points[2, 1] += 100
            self.assertEqual(step(1), 177)
            segment.reset()
            self.assertEqual(step(1), 203)

    def test_slow_motion_rounds_half_bytes_up(self):
        segment = head.HeadSegment(mean=self.mean, session=None)
        values = [np.full((128, 128), n, np.uint8) for n in (10, 12)]
        with patch.object(head, "head_alpha", side_effect=values):
            segment.update(frame=self.frame, points=self.points, identifier=1)
            self.points[1, 0] += 1
            _, mask = segment.update(frame=self.frame, points=self.points, identifier=1)
        self.assertEqual(mask[0, 0], 11)

    def test_shared_contour_keeps_separate_masks_on_promotion(self):
        segment = head.HeadSegment(mean=self.mean, session=None)
        other = self.points.copy()
        other[1, 0] += 1
        peer = dict(identifier=2, camera_points=other)
        values = [np.full((128, 128), n, np.uint8) for n in (10, 210, 50, 170)]
        with patch.object(head, "head_alpha", side_effect=values) as network:
            def pair():
                return segment.update(frame=self.frame, points=self.points, identifier=1, peers=[peer])
            self.assertEqual(pair()[1][0, 0], 10)
            self.assertEqual(pair()[1][0, 0], 20)
            _, mask = segment.update(frame=self.frame, points=other, identifier=2)
            self.assertEqual(mask[0, 0], 200)
            self.assertEqual(set(segment.masks), {2})
            self.assertEqual(network.call_count, 4)

    def test_reject_missing_truncated_tampered_and_symlinked_models(self):
        with tempfile.TemporaryDirectory() as root:
            folder = Path(root)
            name, length, _ = head.MODELS["mean"]
            path = folder / name
            for size in (None, length - 1, length):
                if size is not None:
                    path.write_bytes(bytes(size))
                with self.assertRaises(ValueError):
                    head.HeadSegment.load(folder=folder)
            target = folder / "outside"
            path.rename(target)
            path.symlink_to(target)
            with self.assertRaisesRegex(ValueError, "missing or invalid"):
                head.HeadSegment.load(folder=folder)

    def test_compact_input_projects_to_source_coordinates_and_resets(self):
        detect, segment = Mock(), Mock()
        detect.side_effect = [dict(identifier=0, camera_points=self.points,
                                   faces=np.zeros((1, 106, 2), np.float32),
                                   metadata=dict(yaw=[.1], pitch=[.2]), rolls=[.3]), None]
        segment.update.return_value = (np.array([[3, 6, 7], [9, 12, 17]], np.float32),
                                       np.full((128, 128), 50, np.uint8))
        tracker = HeadReader(width=1080, height=1920, detect=detect, segment=segment)
        self.assertEqual(tracker.size, (720, 1280))
        source = io.BytesIO((b"S" + bytes(720 * 1280 * 4) + b"R") * 2)
        sink = io.BytesIO()
        serve(source=source, sink=sink, width=1080, height=1920, detect=tracker,
              managed=True, head_segment=True, encode=lambda response: response)
        data = sink.getvalue()
        self.assertEqual(len(data), 2 * 17273)
        np.testing.assert_array_equal(np.frombuffer(data, "<f4", count=6, offset=864), [2, 4, 7, 6, 8, 17])
        self.assertEqual(data[888:], bytes([50]) * 16384 + b"R" + bytes(17272) + b"R")
        self.assertEqual(segment.reset.call_count, 3)
        self.assertEqual(detect.reset.call_count, 2)

    def test_camera_header_and_alternate_detector_layout(self):
        detect, segment, camera = Mock(), Mock(), Mock()
        detect.return_value = dict(identifier=9, camera_points=self.points,
                                   faces=np.zeros((1, 106, 2), np.float32),
                                   metadata=dict(yaw=[0], pitch=[0]), rolls=[0])
        segment.update.return_value = (np.eye(2, 3, dtype=np.float32), np.zeros((128, 128), np.uint8))
        camera.return_value = np.arange(12)
        tracker = HeadReader(width=1080, height=1920, detect=detect, segment=segment,
                             camera=camera, size=(360, 640))
        payload = tracker(rgba=np.zeros((640, 360, 4), np.uint8))
        self.assertEqual(len(payload), 17320)
        np.testing.assert_array_equal(np.frombuffer(payload, "<f4", count=12, offset=864), np.arange(12))
        np.testing.assert_allclose(np.frombuffer(payload, "<f4", count=6, offset=912),
                                   [1 / 3, 0, 0, 0, 1 / 3, 0])
        tracker.reset()
        camera.assert_called_with(points=None)

    def test_mesh_fill_encodes_both_faces_but_only_one_cutout(self):
        detect, segment = Mock(), Mock()
        subjects = [dict(identifier=tag, camera_points=self.points,
                         vertices=np.full((248, 2), tag, np.float32),
                         faces=np.zeros((1, 106, 2), np.float32),
                         metadata=dict(yaw=[0], pitch=[0]), rolls=[0]) for tag in (5, 8)]
        detect.side_effect = [subjects, None]
        segment.update.return_value = (np.eye(2, 3, dtype=np.float32), np.full((128, 128), 99, np.uint8))
        tracker = HeadReader(width=128, height=128, detect=detect, segment=segment, fill=True)
        data = tracker(rgba=self.frame)
        self.assertEqual(len(data), 27244)
        packed = np.frombuffer(data, dtype="<f4", count=2481)
        self.assertEqual(packed[0], 2)
        self.assertTrue(np.all(packed[1:497] == 5))
        self.assertTrue(np.all(packed[497:993] == 8))
        self.assertTrue(np.all(packed[993:] == 0))
        self.assertEqual(data[10860:], bytes([99]) * 16384)
        self.assertEqual(segment.update.call_args.kwargs["identifier"], 5)
        self.assertEqual(segment.update.call_args.kwargs["peers"], [])
        self.assertEqual(tracker(rgba=self.frame), bytes(27244))

    def test_reject_truncated_stream(self):
        with self.assertRaises(EOFError):
            serve(source=io.BytesIO(b"F\x00"), sink=io.BytesIO(), width=8, height=8,
                  detect=Mock(), managed=True, head_segment=True)


if __name__ == "__main__":
    unittest.main()
