import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import effect_depth_worker as depth


class DepthWorkerTests(unittest.TestCase):
    def test_rounds_the_detector_aspect_to_convolution_blocks(self):
        for canvas, size in [((480, 640), (128, 160)), ((1080, 1920), (96, 160)),
                             ((1920, 1080), (160, 96)), ((1, 4096), (32, 160)),
                             ((50, 100), (96, 160)), ((700, 1000), (96, 160))]:
            with self.subTest(canvas=canvas):
                self.assertEqual(depth.depth_layout(width=canvas[0], height=canvas[1]), size)
        for value in [0, 1.5, -1, 4097, np.nan, True, 1920]:
            with self.assertRaises(ValueError):
                depth.depth_layout(width=value, height=1920)

    def test_model_rejected_before_loading(self):
        with tempfile.TemporaryDirectory() as root, patch.object(np, "load") as unpack:
            path = Path(root) / depth.MODEL
            other = path.with_suffix(".test")
            other.write_bytes(bytes(depth.SIZE))
            for kind in ["absent", "link", "short", "changed"]:
                with self.subTest(kind=kind):
                    if kind == "link":
                        path.symlink_to(other)
                    if kind == "short":
                        path.unlink()
                        path.write_bytes(b"bad")
                    if kind == "changed":
                        path.write_bytes(bytes(depth.SIZE))
                    with self.assertRaises(ValueError):
                        depth.load_network(path=path, width=96, height=160)
            unpack.assert_not_called()

    def test_forward_motion_samples_previous_frame_to_the_left(self):
        frame = np.zeros((32, 32, 4), np.uint8)
        raw = np.tile(np.arange(32, dtype=np.float32), (32, 1))
        tracker = depth.DepthTracker(size=(32, 32), predict=Mock(side_effect=[raw, raw * 0, raw * 0]))
        tracker.flow = Mock()
        tracker.flow.calc.return_value = np.full((32, 32, 2), (1, 0), np.float32)
        first = tracker(rgba=frame)
        self.assertEqual(first[3], 24)
        self.assertEqual(first[2], 16)
        self.assertEqual(first[4], 32)
        self.assertEqual(first[8], 65)
        second = tracker(rgba=frame)
        self.assertEqual(second[0:2], bytes(2))
        self.assertEqual(second[31], int(255 * .8 * 30 / 31))
        tracker.reset()
        self.assertEqual(tracker(rgba=frame), bytes(1024))

    def test_managed_full_and_compact_frames_have_identical_rgb_and_reset(self):
        image = np.random.default_rng(4).integers(0, 256, size=(640, 480, 4), dtype=np.uint8)
        compact = cv2.resize(image[:, :, :3], (168, 224))
        expected = cv2.resize(compact, (128, 160), interpolation=cv2.INTER_NEAREST)
        predict = Mock(side_effect=lambda *, rgb: rgb[:, :, 0].astype(np.float32))
        reader = depth.DepthTracker(size=(128, 160), predict=predict)
        data = b"F" + image.tobytes() + b"RS" + cv2.cvtColor(compact, cv2.COLOR_RGB2RGBA).tobytes()
        output = io.BytesIO()
        depth.serve(source=io.BytesIO(data), sink=output, width=480, height=640, detect=reader,
                    managed=True, encode=bytes)
        result = output.getvalue()
        self.assertEqual(len(result), 40961)
        self.assertEqual(result[20480:20481], b"R")
        self.assertEqual(result[:20480], result[20481:])
        for call in predict.call_args_list:
            np.testing.assert_array_equal(call.kwargs["rgb"], expected)
        for message in (b"F", b"S\x00"):
            with self.assertRaises(EOFError):
                depth.serve(source=io.BytesIO(message), sink=output, width=480, height=640,
                            detect=reader, managed=True, encode=bytes)

    def test_bokeh_stretches_only_the_uploaded_plane_after_temporal_blending(self):
        frame = np.zeros((32, 32, 4), np.uint8)
        ramp = np.tile(np.arange(32, dtype=np.float32), (32, 1))
        reader = depth.DepthTracker(size=(32, 32), normalize=True,
                                    predict=Mock(side_effect=[ramp, 31 - ramp, ramp * 0]))
        reader.flow = Mock()
        reader.flow.calc.return_value = np.zeros((32, 32, 2), np.float32)
        initial = reader(rgba=frame)
        self.assertEqual(reader(rgba=frame), initial)
        self.assertAlmostEqual(float(reader.previous.min()), .2, places=5)
        self.assertAlmostEqual(float(reader.previous.max()), .8, places=5)
        reader.reset()
        self.assertEqual(reader(rgba=frame), bytes(1024))

    def test_invalid_output_is_not_carried_into_history(self):
        for raw in [np.zeros((16, 32)), np.full((32, 32), np.nan)]:
            reader = depth.DepthTracker(size=(32, 32), predict=Mock(return_value=raw))
            with self.assertRaises(ValueError):
                reader(rgba=np.zeros((32, 32, 4), np.uint8))
            self.assertIsNone(reader.previous)


if __name__ == "__main__":
    unittest.main()
