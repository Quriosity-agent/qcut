import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_face_ssd import EffectFaceDetector, MODEL_FILENAME, decode, network_size, sample


def empty_heads():
    return [np.zeros((160 // stride, 128 // stride, channels), np.float32)
            for stride, channels in zip((8, 16, 32) * 2, (8, 8, 12, 4, 4, 6), strict=True)]


def decode_heads(heads):
    return decode(heads=heads, size=(128, 160), scales=(128 / 168, 160 / 224))


class EffectFaceSSDTest(unittest.TestCase):
    def test_short_axis_and_half_block(self):
        self.assertEqual(network_size(size=(168, 224)), (128, 160))
        self.assertEqual(network_size(size=(128, 227)), (128, 224))
        self.assertEqual(network_size(size=(398, 224)), (224, 128))
        self.assertEqual(network_size(size=(128, 144)), (128, 128))
        self.assertEqual(network_size(size=(145, 128)), (160, 128))
        for size in [(15, 150), (128, 2800), (0, 0)]:
            with self.assertRaises(ValueError):
                network_size(size=size)

    def test_source_sampling_retains_double_precision_floor(self):
        rgba = np.zeros((224, 168, 4), np.uint8)
        rgba[:, :, 2] = np.arange(224, dtype=np.uint8)[:, None]
        rgba[:, :, 0] = 210
        rgba[:, :, 3] = 255
        tensor = sample(rgba=rgba, target=(128, 160))
        self.assertEqual(tensor.shape, (1, 3, 160, 128))
        self.assertTrue(tensor.flags.c_contiguous)
        np.testing.assert_array_equal(tensor[0, :, 45, 0], [62 - 128, -128, 82])

    def test_neutral_and_below_threshold_scores_are_empty(self):
        heads = empty_heads()
        heads[5][1, 2, 3] = 12
        boxes, scores = decode_heads(heads)
        self.assertEqual(boxes.shape, (0, 4))
        self.assertEqual(scores.shape, (0,))

    def test_inclusive_endpoints_and_cross_scale_suppression(self):
        heads = empty_heads()
        heads[5][2, 2, [0, 3]] = [-89, 89]
        heads[2][2, 2, [0, 3, 6, 9]] = [-6, -13, -11, -4]
        heads[4][3, 3, [1, 3]] = [-21, 21]
        heads[1][3, 3, [1, 3, 5, 7]] = [40, 20, 33, 36]
        boxes, scores = decode_heads(heads)
        np.testing.assert_array_equal(boxes, [[45, 29, 68, 98]])
        np.testing.assert_allclose(scores, [0.9961756], atol=1e-7)

    def test_bad_model_rejected_before_session(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / MODEL_FILENAME
            with self.assertRaises(ValueError):
                EffectFaceDetector(model=path)
            path.write_bytes(b"wrong")
            with self.assertRaises(ValueError):
                EffectFaceDetector(model=path)
            link = path.with_suffix(".link")
            link.symlink_to(path)
            with self.assertRaises(ValueError):
                EffectFaceDetector(model=link)

    def test_requires_prepared_rgba(self):
        detector = EffectFaceDetector.__new__(EffectFaceDetector)
        detector.session = Mock()
        with self.assertRaises(ValueError):
            detector.detect(rgba=np.zeros((224, 168, 4), np.uint8), prepared_algorithm=False)
        with self.assertRaises(ValueError):
            detector.detect(rgba=np.zeros((224, 168, 3), np.uint8), prepared_algorithm=True)
        detector.session.run.return_value = [x[None] for x in empty_heads()]
        result = detector.detect(rgba=np.zeros((224, 168, 4), np.uint8), prepared_algorithm=True)
        self.assertEqual(result["rects"].shape, (0, 4))
        detector.session.run.assert_called_once()


if __name__ == "__main__":
    unittest.main()
