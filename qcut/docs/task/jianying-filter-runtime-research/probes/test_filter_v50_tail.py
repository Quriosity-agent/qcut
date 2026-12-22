import math
import unittest

import numpy as np

from filter_v50_tail import decode_classifier, expand_signed_plane


def reference(*, plane):
    h, w = plane.shape
    output = np.empty((2 * h, 2 * w), np.int8)
    for i, j in np.ndindex(output.shape):
        y, x = i / 2 - .25, j / 2 - .25
        total = 0.0
        for row in (math.floor(y), math.ceil(y)):
            for col in (math.floor(x), math.ceil(x)):
                if 0 <= row < h and 0 <= col < w:
                    total += int(plane[row, col]) * (1 - abs(y - row)) * (1 - abs(x - col))
        output[i, j] = math.floor(total)
    return output


class TestFilterV50Tail(unittest.TestCase):
    def test_signed_extremes_with_zero_exterior(self):
        for value, expected in ((-128, -72), (-1, -1), (0, 0), (127, 71)):
            output = expand_signed_plane(plane=np.array([[value]], np.int8))
            np.testing.assert_array_equal(output, np.full((2, 2), expected))
            self.assertEqual(output.dtype, np.int8)

    def test_noncontiguous_planes_and_channel_order(self):
        random = np.random.default_rng(511)
        planes = random.integers(-128, 128, (9, 5, 16), dtype=np.int8)[::-1, :, ::2]
        saved = planes.copy()
        expected = np.stack([reference(plane=p) for p in planes.transpose(2, 0, 1)], axis=2)
        np.testing.assert_array_equal(expand_signed_plane(plane=planes), expected)
        np.testing.assert_array_equal(planes, saved)

    def test_classifier_orientation_and_rounding(self):
        for shape in ((64, 112), (112, 64)):
            plane = np.arange(math.prod(shape), dtype=np.int64).astype(np.int8).reshape(shape)
            alpha = decode_classifier(classifier=plane)
            logits = reference(plane=plane).astype(np.float64) / 8
            expected = (255 / (1 + np.exp(-logits))).astype(np.uint8)
            np.testing.assert_array_equal(alpha, expected)
            self.assertEqual(alpha.dtype, np.uint8)

    def test_all_q3_bins(self):
        plane = np.arange(-128, 128, dtype=np.int8).reshape(16, 16)
        tiled = np.repeat(np.repeat(plane, 4, axis=0), 7, axis=1)
        alpha = decode_classifier(classifier=tiled)
        observed = alpha[2::8, 2::14]
        expected = (255 / (1 + np.exp(-plane.astype(np.float64) / 8))).astype(np.uint8)
        np.testing.assert_array_equal(observed, expected)

    def test_invalid_inputs(self):
        for shape in ((0, 2), (5,), (1, 2, 0), (1, 1, 1, 1)):
            with self.assertRaises(ValueError):
                expand_signed_plane(plane=np.zeros(shape, np.int8))
        for shape in ((112, 64, 1), (64, 64), (128, 224)):
            with self.assertRaises(ValueError):
                decode_classifier(classifier=np.zeros(shape, np.int8))
        for dtype in (np.uint8, np.int16, np.float32, bool):
            with self.assertRaises(TypeError):
                decode_classifier(classifier=np.zeros((64, 112), dtype))


if __name__ == "__main__":
    unittest.main()
