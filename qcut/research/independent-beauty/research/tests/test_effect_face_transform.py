import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from alignment_transform import anchors, effect_acquisition_transform


class EffectTransformTest(unittest.TestCase):
    def test_eye_and_mouth_centres_define_the_first_crop(self):
        points = np.zeros((106, 2), np.float32)
        points[[55, 58, 84, 90]] = [[39, 57], [93, 73], [46, 99], [75, 106]]
        affine, inverse = effect_acquisition_transform(points=points)
        centres = anchors(points=points)
        mapped = centres @ affine[:, :2].T + affine[:, 2]
        np.testing.assert_allclose(mapped, [[60, 60 - 120 / 7], [60, 60 + 120 / 7]], atol=2e-5)
        np.testing.assert_allclose(mapped @ inverse[:, :2].T + inverse[:, 2], centres, atol=2e-5)
        points[42] = [99, 99]
        np.testing.assert_array_equal(effect_acquisition_transform(points=points)[0], affine)

    def test_acquisition_inverse_rounds_before_translation(self):
        points = np.zeros((106, 2), np.float32)
        points[[55, 58, 84, 90]] = [[39, 57], [93, 73], [46, 99], [75, 106]]
        forward, inverse = effect_acquisition_transform(points=points)
        a, _, tx, b, _, ty = forward.ravel()
        norm = np.float32(a * a) + np.float32(b * b)
        x, y = np.float32(a / norm), np.float32(b / norm)
        expected = np.float32([[x, y, -(x * tx + y * ty)], [-y, x, y * tx - x * ty]])
        np.testing.assert_array_equal(inverse, expected)

    def test_degenerate_or_invalid_centres_are_rejected(self):
        points = np.zeros((106, 2), np.float32)
        for bad in (points, points[:105], points.astype(np.float64), points + np.nan):
            with self.assertRaises(ValueError):
                effect_acquisition_transform(points=bad)
