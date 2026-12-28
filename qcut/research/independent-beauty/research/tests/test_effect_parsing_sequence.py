import sys
import unittest
from pathlib import Path
from unittest.mock import Mock

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_parsing_sequence import ParsingSequence
from effect_segment_worker import SegmentReader


class ParsingSequenceTests(unittest.TestCase):
    def setUp(self):
        self.size = (64, 112)
        self.frame = np.zeros((112, 64, 4), np.uint8)
        self.frame[..., 3] = 255
        self.probabilities = np.zeros((112, 64, 2), np.float32)
        self.sequence = ParsingSequence(size=self.size)

    def track(self):
        return self.sequence.track(rgba=self.frame, blit=self.size, probabilities=self.probabilities)

    def test_byte_planes_are_rounded_before_and_after_the_blend(self):
        self.probabilities[:] = (1, .5)
        np.testing.assert_array_equal(self.track()[0, 0], [255, 128])
        self.probabilities[:] = (0, 3 / 255)
        # 178.5 and 90.5 both round upwards.
        np.testing.assert_array_equal(self.track()[0, 0], [179, 91])
        np.testing.assert_array_equal(self.track()[0, 0], [125, 65])

    def test_motion_maps_current_into_previous_and_discards_outside_samples(self):
        self.frame[..., 0] = 255
        self.probabilities[:, 0] = (1, .5)
        self.probabilities[:, -1] = (.5, 1)
        self.track()
        self.frame[..., :3] = (0, 255, 0)
        self.probabilities[:] = 0
        shift = np.zeros((112, 64, 2), np.float32)
        shift[..., 0] = 1
        self.sequence.flow = Mock()
        self.sequence.flow.calc.return_value = shift
        actual = self.track()
        current, previous, initial = self.sequence.flow.calc.call_args.args
        self.assertIsNone(initial)
        np.testing.assert_array_equal(current, 149)
        np.testing.assert_array_equal(previous, 76)
        np.testing.assert_array_equal(actual[0, -2], [90, 179])
        np.testing.assert_array_equal(actual[0, -1], [0, 0])

    def test_invalid_inputs_leave_the_last_valid_mask_intact(self):
        for size in ((7, 112), (64, 64), (112, 72.5)):
            with self.assertRaises(ValueError):
                ParsingSequence(size=size)
        self.probabilities[:] = 1
        self.track()
        self.probabilities[0, 0] = np.nan
        with self.assertRaisesRegex(ValueError, "probabilities"):
            self.track()
        self.probabilities[:] = 0
        np.testing.assert_array_equal(self.track()[0, 0], [179, 179])

    def test_worker_resets_both_motion_and_probabilities_between_sessions(self):
        output = np.zeros((1, 112, 64, 8), np.float32)
        output[..., 4:6] = (.5, 1)
        reader = SegmentReader(mode="parsing", size=(128, 224),
                               predict=Mock(return_value={"final": {"data": output}}))
        self.assertEqual(reader(rgba=self.frame)[:4], bytes([128, 255, 0, 255]))
        output.fill(0)
        self.assertEqual(reader(rgba=self.frame)[:4], bytes([90, 179, 0, 255]))
        reader.reset()
        self.assertEqual(reader(rgba=self.frame)[:4], bytes([0, 0, 0, 255]))

    def test_hair_keeps_per_frame_quantization(self):
        plane = np.full((1, 112, 64, 1), .5, np.float32)
        outputs = {name: {"data": plane} for name in ("hair_1", "skin")}
        reader = SegmentReader(mode="hair", size=self.size, predict=Mock(return_value=outputs))
        self.assertEqual(reader(rgba=self.frame)[:4], bytes([127, 127, 0, 255]))
        plane.fill(0)
        self.assertEqual(reader(rgba=self.frame)[:4], bytes([0, 0, 0, 255]))


if __name__ == "__main__":
    unittest.main()
