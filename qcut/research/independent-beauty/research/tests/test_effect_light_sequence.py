import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_light_sequence import LightingSequence, lighting_matte


class LightingSequenceTest(unittest.TestCase):
    def setUp(self):
        self.frame = np.full((384, 224, 4), [255, 32, 7, 128], np.uint8)
        self.session = Mock()
        self.size = (224, 384)

    def test_normal_session_uses_bgr_and_resets_the_matte_on_every_seek(self):
        normal = np.full((1, 3, 384, 224), np.float32(0))
        normal[0, 0] = -2
        normal[0, 2] = 2
        self.session.run.return_value = [normal]
        mask = np.array([[0, 255], [33, 220]], np.uint8)
        matte = Mock()
        matte.return_value.frame.return_value = mask
        sequence = LightingSequence(session=self.session, size=self.size, silhouette=matte)
        image = np.frombuffer(sequence(rgba=self.frame), np.uint8).reshape(384, 224, 4)
        outputs, inputs = self.session.run.call_args.args
        self.assertEqual(outputs, ["up3.2"])
        np.testing.assert_allclose(inputs["data"][0, :, 0, 0], np.array([7, 32, 255]) / 225, rtol=1e-6)
        np.testing.assert_array_equal(image[0, 0], [0, 128, 255, 0])
        np.testing.assert_array_equal(image[..., 3], cv2.resize(mask, self.size, interpolation=cv2.INTER_LINEAR_EXACT))
        sequence.reset()
        self.assertEqual(matte.call_count, 2)

    def test_depth_normalizes_after_tracking_and_covers_a_flat_field(self):
        depth = np.full((1, 1, 384, 224), .5, np.float32)
        self.session.run.return_value = [depth]
        sequence = LightingSequence(session=self.session, size=self.size)
        result = np.frombuffer(sequence(rgba=self.frame), np.uint8).reshape(384, 224, 4)
        np.testing.assert_array_equal(result[0, 0], [0, 0, 0, 255])
        outputs, inputs = self.session.run.call_args.args
        self.assertEqual(outputs, ["Sigmoid_294"])
        np.testing.assert_allclose(inputs["data"][0, :, 0, 0], np.array([255, 32, 7]) * .0078 - 1,
                                   rtol=1e-6)
        depth = depth.copy()
        depth[0, 0, :, :20] = .9
        self.session.run.return_value = [depth]
        result = np.frombuffer(sequence(rgba=self.frame), np.uint8).reshape(384, 224, 4)
        np.testing.assert_array_equal(result[0, 0], [255] * 4)
        self.assertAlmostEqual(float(sequence.previous[0, 0]), .58, places=6)

    def test_fields_sample_the_previous_image_at_positive_flow_and_replicate_the_border(self):
        for normal, weight in ((False, .8), (True, .7)):
            sequence = LightingSequence(session=self.session, size=self.size,
                                        silhouette=(lambda: Mock()) if normal else None)
            first = np.broadcast_to(np.arange(224, dtype=np.float32), (384, 224)).copy()
            if normal:
                first = np.stack([first] * 3, axis=-1)
            sequence.track(image=self.frame, current=first)
            prior_gray = sequence.gray
            motion = np.full((384, 224, 2), [1., 0.], np.float32)
            sequence.flow.calc = Mock(return_value=motion)
            new = np.zeros_like(self.frame)
            field = sequence.track(image=new, current=np.zeros_like(first))
            self.assertIs(sequence.flow.calc.call_args.args[1], prior_gray)
            np.testing.assert_allclose(field[:, 0], weight)
            np.testing.assert_allclose(field[:, -1], weight * 223)

    def test_malformed_outputs_do_not_advance_history(self):
        sequence = LightingSequence(session=self.session, size=self.size)
        for output in [np.zeros((1, 3, 384, 224)), np.full((1, 1, 384, 224), np.nan)]:
            self.session.run.return_value = [output]
            with self.assertRaisesRegex(ValueError, "lighting field"):
                sequence(rgba=self.frame)
            self.assertIsNone(sequence.previous)

    def test_normal_requires_the_compatible_presence_classifier(self):
        with patch("filter_scene_worker.load_session") as load, patch("filter_portrait_head.load_head", return_value=None):
            with self.assertRaisesRegex(ValueError, "classifier"):
                lighting_matte(path="/managed")
            load.assert_called_once_with(kind="portrait", path="/managed", with_features=True)


if __name__ == "__main__":
    unittest.main()
