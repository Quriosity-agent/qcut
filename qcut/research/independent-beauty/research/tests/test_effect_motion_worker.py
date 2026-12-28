import io
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import effect_motion_worker as motion


def field(data):
    return (np.frombuffer(data, dtype=">u2").astype(np.float32).reshape(-1, 2) - 32768) / 256


class MotionWorkerTests(unittest.TestCase):
    def test_signed_vectors_interpolate_and_saturate(self):
        values = np.array([[[-130., 130.], [2.25, -3.125], [0., 0.]]])
        result = field(motion.pack_vectors(vectors=values))
        np.testing.assert_equal(result[0], [-128, 128 - 1 / 256])
        np.testing.assert_equal(result[1:], values[0, 1:])
        with self.assertRaises(ValueError):
            motion.pack_vectors(vectors=np.array([np.nan]))

    def test_cutoff_is_strict_and_cuts_reprime_motion(self):
        tracker = motion.MotionTracker()
        tracker.flow = Mock()
        tracker.flow.calc.return_value = np.ones((60, 40, 2), np.float32)
        for level, expected in [(0, 0), (26, 0), (26, 0), (51, 1), (90, 0), (91, 1)]:
            frame = np.full((121, 81, 4), level, np.uint8)
            result = field(tracker(rgba=frame))
            self.assertEqual(result.shape, (2400, 2))
            np.testing.assert_equal(result, expected)
        self.assertEqual(tracker.flow.calc.call_count, 2)

    def test_forward_dis_and_managed_reset(self):
        pixels = np.random.default_rng(0).integers(70, 155, (160, 192, 4), dtype=np.uint8)
        start = b"F" + pixels.tobytes()
        shifted = b"F" + np.roll(pixels, 4, axis=1).tobytes()
        stream = io.BytesIO()
        motion.serve(source=io.BytesIO(start + shifted + b"R" + shifted), sink=stream,
                     width=192, height=160, managed=True, detect=motion.MotionTracker(),
                     encode=lambda response: response)
        result = stream.getvalue()
        n = 192 * 160
        self.assertEqual(result[2 * n:2 * n + 1], b"R")
        np.testing.assert_equal(field(result[:n]), 0)
        np.testing.assert_equal(field(result[2 * n + 1:]), 0)
        self.assertGreater(np.median(field(result[n:2 * n])[:, 0]), 1.5)

    def test_tiny_frames_skip_dis(self):
        tracker = motion.MotionTracker()
        frame = np.zeros((1, 1, 4), dtype=np.uint8)
        self.assertEqual(tracker(rgba=frame), tracker(rgba=frame + 2))


if __name__ == "__main__":
    unittest.main()
