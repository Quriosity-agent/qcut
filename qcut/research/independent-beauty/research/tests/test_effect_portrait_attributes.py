from pathlib import Path
import struct
import sys
import unittest
from unittest.mock import MagicMock

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from alignment_sampling import signed_input
from effect_portrait_attributes import TARGETS, PortraitAttributes, attribute_input, probabilities, style_vote


def points_for(side):
    x, y, u, v = TARGETS[side]
    points = np.zeros((106, 2), np.float32)
    points[55], points[58] = [x - 3, y], [x + 3, y]
    points[84], points[90] = [u - 7, v], [u + 7, v]
    return points


def labels(count, *indices):
    return [np.eye(count, dtype=np.float32)[i].reshape(1, 1, 1, count) for i in indices]


class PortraitAttributeTests(unittest.TestCase):
    def setUp(self):
        self.frame = np.full((256, 256, 4), [230, 211, 91, 20], np.uint8)

    def test_identical_midpoints_reproduce_bgr_q7_without_alpha(self):
        for side in [224, 256]:
            sample = attribute_input(frame=self.frame, points=points_for(side), side=side)
            self.assertEqual(sample.shape, (1, side, side, 3))
            self.assertEqual(sample.dtype, np.int16)
            np.testing.assert_array_equal(sample[0, 22, 43], [-37, 83, 102])

    def test_224_guard_does_not_enable_other_large_sizes(self):
        with self.assertRaises(ValueError):
            signed_input(frame=self.frame, forward=np.eye(2, 3, dtype=np.float32), size=(224, 225))
        with self.assertRaises(ValueError):
            attribute_input(frame=self.frame, points=points_for(224), side=160)
        with self.assertRaises(ValueError):
            attribute_input(frame=self.frame, points=np.zeros((106, 2), np.float32), side=224)

    def test_vote_discards_oldest_breaks_ties_and_restarts_for_a_new_subject(self):
        age = MagicMock(side_effect=labels(2, 1, 0, 1))
        exp = MagicMock(side_effect=labels(7, 6, 3, 6, 3, 3, 1, 0))
        model = PortraitAttributes(age=age, expression=exp)
        args = dict(frame=self.frame, points=points_for(224), angles=(0, 0, 0))
        track = [model.update(**args, identifier=0) for _ in range(5)]
        self.assertEqual(age.call_count, 1)
        self.assertEqual([row.expression for row in track], [6, 3, 6, 3, 3])
        self.assertEqual(track[0].packet(), struct.pack("<III", 0, 1, 6))
        self.assertEqual(model.update(**args, identifier=2), (2, 2, 1))
        model.reset()
        self.assertEqual(model.update(**args, identifier=2), (2, 1, 0))
        self.assertEqual(age.call_count, 3)

    def test_hold_style_inside_confidence_band_until_the_next_detection_interval(self):
        age = MagicMock(side_effect=[np.array([.57, .43], np.float32).reshape(1, 1, 1, 2), labels(2, 0)[0]])
        model = PortraitAttributes(age=age, expression=MagicMock(return_value=labels(7, 6)[0]))
        args = dict(frame=self.frame, points=points_for(224), angles=(0, 0, .6), identifier=8)
        for _ in range(10):
            pending = model.update(**args)
            self.assertEqual(pending.packet(), struct.pack("<IiI", 8, -1, 6))
        self.assertEqual(age.call_count, 1)
        self.assertEqual(model.update(**args).gender, 2)
        self.assertEqual(age.call_count, 2)

    def test_style_thresholds_and_weighted_head_rotation(self):
        for p, expected in [(.3999, 2), (.4, -1), (.5, -1), (.6, -1), (.6001, 1)]:
            choice, _ = style_vote(history=[], probability=p, angles=(0, 0, 0))
            self.assertEqual(choice, expected)
        votes = []
        for _ in range(10):
            _, votes = style_vote(history=votes, probability=1, angles=(0, 0, 1))
        choice, votes = style_vote(history=votes, probability=0, angles=(0, 0, 0))
        self.assertEqual(choice, 2)
        self.assertEqual(len(votes), 10)
        with self.assertRaisesRegex(ValueError, "orientation"):
            style_vote(history=[], probability=.5, angles=(0, np.nan, 0))

    def test_invalid_attributes_do_not_publish_a_decision(self):
        for pair in [[np.nan, 1], [.1, .5], [2, -1]]:
            with self.assertRaises(ValueError):
                probabilities(scores=np.array(pair).reshape(1, 1, 1, 2), count=2)
        with self.assertRaises(ValueError):
            probabilities(scores=np.array([0., 1.]), count=2)
        model = PortraitAttributes(age=MagicMock(), expression=MagicMock())
        for identifier in [-1, 2**32, True]:
            with self.assertRaises(ValueError):
                model.update(frame=self.frame, points=points_for(224), identifier=identifier, angles=(0, 0, 0))


if __name__ == '__main__':
    unittest.main()
