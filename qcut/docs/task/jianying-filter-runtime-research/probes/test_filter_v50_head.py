import unittest

import numpy as np

from filter_v50_head import add_skip, classify


class TestFilterV50Head(unittest.TestCase):
    def test_residual_all_signed_pairs(self):
        signed = np.arange(-128, 128, dtype=np.int8)
        up = np.broadcast_to(signed[:, None, None], (256, 256, 16))
        skip = up.transpose(1, 0, 2)
        expected = np.clip(np.floor(up.astype(np.float64) + skip / 2 + 0.5), 0, 127)
        result = add_skip(up3=up, skip=skip)
        np.testing.assert_array_equal(expected, result)
        self.assertEqual(result.dtype, np.int8)

    def test_classifier_ties_and_saturation(self):
        up = np.ones((1, 1, 16), np.int8)
        kernel = np.zeros(16, np.int8)
        for bias in [-(1 << 31), -193, -192, -64, 63, 64, 191, 192, (1 << 31) - 1]:
            value = classify(activation=up, kernel=kernel, bias=bias)
            self.assertEqual(value.item(), max(-128, min(127, (bias + 64) // 128)))
            self.assertEqual(value.dtype, np.int8)

    def test_noncontiguous_and_widened_accumulation(self):
        rng = np.random.default_rng(519)
        x = rng.integers(-128, 128, (7, 9, 16), dtype=np.int8)[::-1]
        w = rng.integers(-128, 128, 16, dtype=np.int8)[::-1]
        wanted = [[sum(int(a) * int(b) for a, b in zip(row, w)) for row in block] for block in x]
        expected = np.clip((np.array(wanted) - 391 + 64) // 128, -128, 127)
        np.testing.assert_array_equal(expected, classify(activation=x, kernel=w, bias=-391))

    def test_reject_bad_parameters(self):
        x = np.zeros((5, 7, 16), np.int8)
        w = np.zeros(16, np.int8)
        for invalid in (x.astype(np.float32), x[..., :15], x[0], x[:0], None):
            with self.assertRaises(ValueError):
                classify(activation=invalid, kernel=w, bias=0)
            with self.assertRaises(ValueError):
                add_skip(up3=x, skip=invalid)
        with self.assertRaises(ValueError):
            add_skip(up3=x, skip=x[:1])
        for invalid in (np.zeros(16, np.uint8), w[:-1], w[None]):
            with self.assertRaises(ValueError):
                classify(activation=x, kernel=invalid, bias=0)
        for bias in (1 << 31, -1 - (1 << 31), 1.0, True):
            with self.assertRaises(ValueError):
                classify(activation=x, kernel=w, bias=bias)


if __name__ == "__main__":
    unittest.main()
