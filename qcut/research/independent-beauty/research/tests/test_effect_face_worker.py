import io
import sys
from pathlib import Path
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_face_worker import packet, serve


class EffectFaceTest(unittest.TestCase):
    def setUp(self):
        self.face = dict(faces=np.tile([.25, .75], (1, 106, 1)),
                         metadata=dict(yaw=[1], pitch=[2]), rolls=[3])

    def test_pixels_pose_and_loss(self):
        results = iter([self.face, None])
        sink = io.BytesIO()
        serve(source=io.BytesIO(bytes(2 * 8 * 16 * 4)), sink=sink, width=8, height=16,
              detect=lambda **_: next(results))
        a, b = np.frombuffer(sink.getvalue(), "<f4").reshape(2, 216)
        np.testing.assert_equal(a, [1] + [2, 4] * 106 + [1, 2, 3])
        np.testing.assert_equal(b, np.zeros_like(a))

    def test_invalid_face(self):
        for points in (np.zeros((2, 106, 2)), np.full((1, 106, 2), np.nan)):
            with self.assertRaises(ValueError):
                packet(result={**self.face, "faces": points}, width=8, height=16)

    def test_incomplete_input(self):
        with self.assertRaises(EOFError):
            serve(source=io.BytesIO(b"abc"), sink=io.BytesIO(), width=1, height=1,
                  detect=lambda **_: None)
