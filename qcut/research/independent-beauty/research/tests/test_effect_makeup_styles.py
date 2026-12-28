from pathlib import Path
import sys
import unittest
from unittest.mock import MagicMock

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_makeup_styles import MakeupDetector, style_options
from effect_portrait_attributes import TARGETS


def subject(identifier, *, size=(224, 224)):
    x, y, u, v = TARGETS[224]
    points = np.zeros((106, 2), np.float32)
    points[55], points[58] = [x - 3, y], [x + 3, y]
    points[84], points[90] = [u - 7, v], [u + 7, v]
    return dict(identifier=identifier, algorithm_size=size, camera_points=points,
                metadata=dict(yaw=[0.], pitch=[0.], roll=0.))


def scores(*values):
    return [np.array([[[[1 - value, value]]]], np.float32) for value in values]


class MakeupStyleTests(unittest.TestCase):
    def setUp(self):
        self.detect = MagicMock()
        self.age = MagicMock()
        self.capture = MakeupDetector(detect=self.detect, age=self.age)
        self.frame = np.full((224, 224, 4), [220, 117, 31, 200], np.uint8)

    def read(self, *identifiers):
        faces = [subject(i) for i in identifiers]
        self.detect.return_value = faces
        self.assertIs(self.capture(rgba=self.frame), faces)
        payload = np.float32(len(faces)).tobytes() + b"suffix"
        encoded = self.capture.encode(payload)
        self.assertEqual(encoded[5:], payload)
        return list(encoded[:5])

    def test_reorder_and_loss_are_keyed_by_tracker_identity(self):
        self.age.side_effect = scores(1, 0, 0)
        self.assertEqual(self.read(12, 49), [1, 2, 0, 0, 0])
        self.assertEqual(self.read(49, 12), [2, 1, 0, 0, 0])
        self.assertEqual(self.read(49), [2, 0, 0, 0, 0])
        self.assertEqual(self.age.call_count, 2)
        self.assertEqual(self.read(12, 49), [2, 2, 0, 0, 0])
        self.assertEqual(self.read(), [0] * 5)
        self.assertFalse(self.capture.tracks)

    def test_unknown_routes_retry_only_at_detector_intervals(self):
        self.age.side_effect = scores(.4, .6, 0, 1)
        for _ in range(10):
            self.assertEqual(self.read(1, 2), [0] * 5)
        self.assertEqual(self.age.call_count, 2)
        self.assertEqual(self.read(1, 2), [2, 1, 0, 0, 0])
        for _ in range(20):
            self.assertEqual(self.read(2, 1), [1, 2, 0, 0, 0])
        self.assertEqual(self.age.call_count, 4)

    def test_reset_and_failed_fit_never_reuse_a_packet(self):
        self.age.side_effect = scores(1, 0)
        self.assertEqual(self.read(0)[0], 1)
        self.assertEqual(self.capture.encode(bytes(32)), bytes(37))
        self.capture.reset()
        self.detect.reset.assert_called_once()
        self.assertEqual(self.capture.routes, bytes(5))
        self.assertEqual(self.read(0)[0], 2)

    def test_full_frame_and_prescaled_input_agree(self):
        self.age.side_effect = scores(0, 0)
        self.read(1)
        self.frame = np.repeat(np.repeat(self.frame, 2, axis=1), 2, axis=0)
        self.read(2)
        a, b = self.age.call_args_list
        np.testing.assert_array_equal(a.args[0], b.args[0])

    def test_capacity_and_malformed_slots(self):
        self.age.side_effect = scores(1, 0, 1, 0, 1)
        self.assertEqual(self.read(0, 1, 2, 3, 4), [1, 2, 1, 2, 1])
        for ids in [(1, 1), (-1,), (True,), tuple(range(6))]:
            with self.assertRaises(ValueError):
                self.read(*ids)
        self.detect.return_value = [subject(1), subject(2, size=(100, 100))]
        with self.assertRaises(ValueError):
            self.capture(rgba=self.frame)

    def test_option_preserves_camera_flags(self):
        tail = ["--face-camera", "--scene-camera", "sprite"]
        self.assertEqual(style_options(flags=tail), (None, tail))
        self.assertEqual(style_options(flags=["--makeup-styles", "/pack", *tail]), ("/pack", tail))
        for bad in [[], [""], tail]:
            with self.assertRaises(ValueError):
                style_options(flags=["--makeup-styles", *bad])
