"""Partial effect faces use the previous accepted pose and their own two-anchor crop."""
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from alignment_sequence import Sequence, partial_effect_face
from body_face_start import start_video_face
from effect_face_worker import reader


def landmarks():
    points = np.full((106, 2), 60, np.float32)
    points[[55, 58, 84, 90]] = [[44, 60 - 120 / 7], [76, 60 - 120 / 7], [48, 60 + 120 / 7], [72, 60 + 120 / 7]]
    return points


def mock_heads(*, points, probability, yaw=0):
    return {
        "fc_landmark_s1": points.reshape(1, 1, 1, 212),
        "prob": np.array(probability, np.float32).reshape(1, 1, 1, -1),
        "fc_yaw": np.array([yaw], np.float32),
        "fc_pitch": np.array([0], np.float32),
    }


class PartialEffectTest(unittest.TestCase):
    def setUp(self):
        self.frame = np.full((100, 100, 4), 128, np.uint8)
        self.box = np.array([10, 10, 80, 80], np.float32)
        self.assets = {"order": np.arange(106), "mean": landmarks() * np.float32(256 / 120)}
        self.models = {key: Mock() for key in ("seed120", "partial120", 120)}
        self.seed = landmarks()
        self.models["seed120"].infer.return_value = mock_heads(points=self.seed, probability=[.99, .01], yaw=31)
        self.models["partial120"].infer.return_value = mock_heads(points=landmarks(), probability=[.55, .45])
        self.models[120].infer.return_value = mock_heads(points=np.zeros_like(self.seed), probability=[.3, .2, .5])

    def test_incomplete_effect_models_fail_before_inference(self):
        for missing in self.models:
            with self.subTest(missing=missing), self.assertRaises(ValueError):
                Sequence(model_root=None, models={k: v for k, v in self.models.items() if k != missing})

    def test_yaw_and_previous_decision_select_inclusive_axis_thresholds(self):
        size = (100, 120)
        for yaw, previous, limits in (
            (-30, False, (30, 50)), (30, True, (18, 30)),
            (-30.01, False, (10, 30)), (30.01, True, (6, 18)),
        ):
            for axis, limit in enumerate(limits):
                for value in (-.001, size[axis]):
                    with self.subTest(yaw=yaw, axis=axis, value=value):
                        points = np.zeros((106, 2), np.float32)
                        points[:limit - 1, axis] = value
                        self.assertFalse(partial_effect_face(points=points, size=size, yaw=yaw, previous=previous))
                        points[limit - 1, axis] = value
                        self.assertTrue(partial_effect_face(points=points, size=size, yaw=yaw, previous=previous))

    def test_seed_turn_switches_to_partial_then_normal_as_face_returns(self):
        self.seed[:10, 0] = 0
        detector = Mock()
        detector.detect.return_value = {"rects": self.box[None]}
        with (patch("effect_face_worker.specialized_models", return_value=True),
              patch("effect_face_ssd.EffectFaceDetector", return_value=detector),
              patch("body_video_face_sequence.load_assets", return_value=self.assets),
              patch("effect_face_alignment.load_effect_alignment", return_value=self.models)):
            detect = reader(root=Path("/unused/research"), width=100, height=100)
        self.assertIsNone(detect(rgba=self.frame))
        self.assertIsNotNone(detect(rgba=self.frame))
        self.models["partial120"].infer.assert_called_once()
        self.models[120].infer.assert_not_called()
        self.assertIsNotNone(detect(rgba=self.frame))
        self.models[120].infer.assert_called_once()

    def test_lumi_acquires_without_double_seed_and_detects_on_every_frame(self):
        detector = Mock()
        detector.detect.side_effect = [{"rects": self.box[None]}, {"rects": self.box[None][:0]}, {"rects": self.box[None][:0]}]
        with (patch("effect_face_worker.specialized_models", return_value=True),
              patch("effect_face_ssd.EffectFaceDetector", return_value=detector),
              patch("body_video_face_sequence.load_assets", return_value=self.assets),
              patch("effect_face_alignment.load_effect_alignment", return_value=self.models)):
            detect = reader(root=Path("/unused/research"), width=100, height=100, lumi=True, timeline=True)
        for count in range(1, 4):
            self.assertIsNotNone(detect(rgba=self.frame))
            self.assertEqual(detector.detect.call_count, count)
            self.assertEqual(self.models[120].infer.call_count, count)
        self.models["seed120"].infer.assert_called_once()

    def test_seek_red_eyes_acquires_a_late_face_on_the_compact_blit(self):
        detector = Mock()
        empty = {"rects": self.box[None][:0]}
        detector.detect.side_effect = [empty, empty, empty, {"rects": self.box[None]}]
        with (patch("effect_face_worker.specialized_models", return_value=True),
              patch("effect_face_ssd.EffectFaceDetector", return_value=detector),
              patch("body_video_face_sequence.load_assets", return_value=self.assets),
              patch("effect_face_alignment.load_effect_alignment", return_value=self.models)):
            detect = reader(root=Path("/unused/research"), width=1080, height=1920,
                            timeline=True, continuous_detection=True)
        frame = np.full((227, 128, 4), 128, np.uint8)
        for _ in range(3):
            self.assertIsNone(detect(rgba=frame))
        result = detect(rgba=frame)
        self.assertIsNotNone(result)
        self.assertEqual(result["algorithm_size"], (128, 227))
        self.assertEqual(detector.detect.call_count, 4)
        self.models["seed120"].infer.assert_called_once()
        self.models[120].infer.assert_called_once()

    def test_partial_cache_is_separate_from_mean_fit_and_clears_on_loss(self):
        engine, _, face, size = start_video_face(algorithm=self.frame, box=self.box, assets=self.assets,
                                                 models=self.models, model_root=None, seed_only=True)

        def step(index):
            return engine.process(rgba=self.frame, size=size, index=index, face=face)

        self.assertTrue(step(1)["transform_refreshed"])
        engine.partial = True
        partial = step(2)
        self.assertFalse(partial["transform_refreshed"])
        np.testing.assert_array_equal(partial["stage1"], landmarks())
        engine.partial = False
        self.assertTrue(step(3)["transform_refreshed"])
        self.assertFalse(step(4)["transform_refreshed"])
        engine.partial = True
        self.assertFalse(step(5)["transform_refreshed"])
        engine.process(rgba=self.frame, size=size, index=6, face=None, discarded_tracking=True)
        self.assertEqual(self.models["partial120"].infer.call_count, 3)
        self.assertFalse(engine.partial)
        self.assertIsNone(engine.effect_transform)
