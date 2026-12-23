import sys
import unittest
from pathlib import Path
from unittest.mock import Mock

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from filter_portrait_flow import smooth


class PortraitFlowTests(unittest.TestCase):
    def setUp(self):
        self.raw = np.full((128, 224), .75, np.float32)
        self.previous = np.full_like(self.raw, .25)
        self.gray = np.ones(self.raw.shape, np.uint8)
        self.previous_gray = np.zeros_like(self.gray)
        self.backward = np.zeros((*self.gray.shape, 2), np.float32)
        self.forward = np.zeros_like(self.backward)
        self.flow = Mock()
        self.flow.calc.side_effect = [self.backward, self.forward]

    def process(self, *, force_refresh=False):
        return smooth(raw=self.raw, previous=self.previous, gray=self.gray,
                      previous_gray=self.previous_gray, flow=self.flow,
                      force_refresh=force_refresh)

    def test_repeat_and_periodic_refresh(self):
        self.gray[:] = self.previous_gray
        np.testing.assert_array_equal(self.process(), self.previous)
        self.flow.calc.assert_not_called()
        np.testing.assert_allclose(self.process(force_refresh=True), .35, atol=1e-7)

    def test_bidirectional_average_warps_to_nearest_and_clamps(self):
        self.previous[:, 0] = .5
        self.previous[1, 1] = .625
        self.backward[:] = [-2, 1]
        self.forward[:] = [0, 0]
        output = self.process()
        first, second = self.flow.calc.call_args_list
        self.assertIs(first.args[0], self.gray)
        self.assertIs(first.args[1], self.previous_gray)
        self.assertIs(second.args[0], self.previous_gray)
        self.assertIs(second.args[1], self.gray)
        np.testing.assert_allclose(output[0, :4], [.725, .725, .7375, .7], atol=1e-7)

    def test_low_motion_warps_without_refreshing(self):
        self.previous[1, 2] = .375
        self.backward[..., 1] = .2
        self.backward[1, 1, 0] = 2
        expected = self.previous.copy()
        expected[1, 1] = .375
        np.testing.assert_array_equal(self.process(), expected)

    def test_scene_change_discards_unrelated_history(self):
        self.backward[:, :, 0] = 2
        self.raw[:] = .125
        np.testing.assert_array_equal(self.process(), self.raw)

    def test_shape_change_requires_reset(self):
        self.gray = self.gray.T
        with self.assertRaises(ValueError):
            self.process()
        self.flow.calc.assert_not_called()

    def test_tall_masks_share_the_striped_motion_estimator(self):
        self.raw = self.raw.T.copy()
        self.previous = self.previous.T.copy()
        self.gray = self.gray.T.copy()
        self.previous_gray = self.previous_gray.T.copy()
        self.flow.calc.side_effect = lambda a, b, _: np.zeros((*a.shape, 2), np.float32)
        np.testing.assert_array_equal(self.process(), self.previous)
        self.assertEqual(self.flow.calc.call_count, 6)
        for request in self.flow.calc.call_args_list:
            self.assertEqual(request.args[0].shape, (160, 128))
