import hashlib
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from body_face_policy import RejectedVideoFace
from effect_face_alignment import (
    MODEL_SHA256, EffectFaceHead, absolute_effect_points, accept_effect, initialize_effect_face,
)


class EffectAlignmentTest(unittest.TestCase):
    @staticmethod
    def probabilities(*values):
        return np.asarray(values, np.float32).reshape(1, 1, 1, -1)

    def test_verified_head_compiles_once_without_reopening_the_model(self):
        data = b"test model"
        model = ("test.onnx", hashlib.sha256(data).hexdigest())
        with tempfile.TemporaryDirectory() as folder, patch.dict(MODEL_SHA256, {"seed120": model}), \
                patch("effect_face_alignment.cpu_session") as create:
            root = Path(folder)
            (root / model[0]).write_bytes(data)
            head = EffectFaceHead(root=root, key="seed120")
            (root / model[0]).write_bytes(b"changed")
            with self.assertRaises(ValueError):
                head.infer(tensor=np.array([0]))
            create.assert_not_called()
            create.return_value.run.return_value = [
                np.zeros((1, 1, 1, 212), np.float32), self.probabilities(1, 0),
                self.probabilities(0), self.probabilities(0),
            ]
            head.infer(tensor=np.zeros((1, 120, 120, 3), np.int16))
            head.prepare()
            create.assert_called_once_with(data=data, optimize=True)
            self.assertIsNone(head._model)

    def test_overlapping_capture_shares_the_same_compilation(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event

        data = b"test model"
        model = ("test.onnx", hashlib.sha256(data).hexdigest())
        entered, requested, release = Event(), Event(), Event()

        def compile_session(**_):
            entered.set()
            self.assertTrue(release.wait(5))
            return Mock()

        with tempfile.TemporaryDirectory() as folder, patch.dict(MODEL_SHA256, {"seed120": model}), \
                patch("effect_face_alignment.cpu_session", side_effect=compile_session) as create:
            root = Path(folder)
            (root / model[0]).write_bytes(data)
            head = EffectFaceHead(root=root, key="seed120")

            def capture():
                requested.set()
                head.prepare()

            with ThreadPoolExecutor(max_workers=2) as pool:
                warm = pool.submit(head.prepare)
                try:
                    self.assertTrue(entered.wait(5))
                    read = pool.submit(capture)
                    self.assertTrue(requested.wait(5))
                finally:
                    release.set()
                warm.result(timeout=5)
                read.result(timeout=5)
            create.assert_called_once_with(data=data, optimize=True)
            self.assertIsNone(head._model)

    def test_different_seed_and_tracking_probability_gates(self):
        for seed, values in ((True, [.9, .1]), (False, [.15, .6, .25])):
            with self.subTest(seed=seed):
                scores = self.probabilities(*values)
                expected = .9 if seed else .4
                self.assertEqual(accept_effect(probability=scores, seed=seed), np.float32(expected))
                scores[..., 0] -= np.float32(.001)
                with self.assertRaises(RejectedVideoFace):
                    accept_effect(probability=scores, seed=seed)

    def test_partial_head_uses_two_channels_and_tracking_threshold(self):
        head = EffectFaceHead.__new__(EffectFaceHead)
        head.seed, head.partial = False, True
        head.session = Mock()
        raw = np.zeros((1, 1, 1, 212), np.float32)
        scores = self.probabilities(.4, .6)
        angle = self.probabilities(0.)
        head.session.run.return_value = [raw, scores, angle, angle]
        tensor = np.zeros((1, 120, 120, 3), np.int16)
        self.assertIs(head.infer(tensor=tensor)["prob"], scores)
        scores[..., 0] = np.nextafter(np.float32(.4), np.float32(0))
        with self.assertRaises(RejectedVideoFace):
            head.infer(tensor=tensor)
        with self.assertRaises(ValueError):
            accept_effect(probability=self.probabilities(.1, .6, .3), seed=False, partial=True)
        with self.assertRaises(ValueError):
            accept_effect(probability=scores, seed=True, partial=True)

    def test_partial_coordinates_preserve_out_of_frame_landmarks(self):
        raw = np.zeros((1, 1, 1, 212), np.float32)
        raw[..., :2] = [-3, 121]
        inverse = np.asarray([[0, -2, 100], [2, 0, 1]], np.float32)
        stage, points = absolute_effect_points(heads={"fc_landmark_s1": raw},
                                               order=np.arange(105, -1, -1), inverse=inverse)
        np.testing.assert_array_equal(stage[-1], [-3, 121])
        np.testing.assert_array_equal(points[-1], [-142, -5])
        np.testing.assert_array_equal(points[0], [100, 1])

    def test_rejects_invalid_scores_and_shapes(self):
        for p in ((.9, .1, 0.), (np.nan, 0.), (-.2, 1.2), (.3,), (.9, np.inf)):
            with self.assertRaises(ValueError):
                accept_effect(probability=self.probabilities(*p), seed=True)

    def test_seed_is_absolute_with_permutation_and_endpoint_transform(self):
        image = np.zeros((224, 168, 4), np.uint8)
        image[:] = [210, 94, 17, 255]
        raw = np.zeros((1, 1, 1, 212), np.float32)
        raw[..., :2] = 119
        model = Mock()
        model.infer.return_value = {"fc_landmark_s1": raw}
        face = {"initialization": {"box": [45, 29, 68, 98]}, "order": np.arange(105, -1, -1)}
        result = {"heads": {}, "tensors": {}}
        initialize_effect_face(algorithm=image, face=face, model=model, result=result)
        self.assertEqual(result["seed_crop"]["rect"], (-4, 9, 137, 137))
        tensor = result["tensors"]["seed120"]
        self.assertEqual(tensor.shape, (1, 120, 120, 3))
        self.assertEqual(tensor.dtype, np.int16)
        np.testing.assert_array_equal(tensor[0, 0, 0], [-128] * 3)
        np.testing.assert_array_equal(tensor[0, 40, 50], [-111, -34, 82])
        np.testing.assert_allclose(result["seed"][0], [-4, 9], atol=1e-5)
        np.testing.assert_allclose(result["seed"][-1], [132, 145], atol=2e-5)
        self.assertEqual(set(result["heads"]), {"seed120"})

    def test_upscale_uses_nearest_and_preserves_bgr_orientation(self):
        image = np.zeros((100, 100, 4), np.uint8)
        image[:, :, 2] = np.arange(100)
        model = Mock()
        model.infer.return_value = {"fc_landmark_s1": np.zeros((1, 1, 1, 212), np.float32)}
        face = {"initialization": {"box": [40, 40, 20, 20]}, "order": np.arange(106)}
        result = {"heads": {}, "tensors": {}}
        initialize_effect_face(algorithm=image, face=face, model=model, result=result)
        self.assertEqual(result["seed_crop"]["rect"], (36, 36, 28, 28))
        np.testing.assert_array_equal(result["tensors"]["seed120"][0, 0, :6, 0], [-92] * 5 + [-91])

    def test_rejects_missing_altered_and_linked_models(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for key, (name, _) in MODEL_SHA256.items():
                path = root / name
                with self.assertRaises(ValueError):
                    EffectFaceHead(root=root, key=key)
                path.write_bytes(b"changed")
                with self.assertRaises(ValueError):
                    EffectFaceHead(root=root, key=key)
                target = path.rename(path.with_suffix(".tmp"))
                path.symlink_to(target)
                with self.assertRaises(ValueError):
                    EffectFaceHead(root=root, key=key)

    def test_checks_tensor_before_inference_and_validates_outputs(self):
        head = EffectFaceHead.__new__(EffectFaceHead)
        head.seed, head.partial = True, False
        head.session = Mock()
        valid = np.zeros((1, 120, 120, 3), np.int16)
        for invalid in (valid[0], valid.astype(np.int8), valid + 128, valid - 129):
            with self.assertRaises(ValueError):
                head.infer(tensor=invalid)
        head.session.run.assert_not_called()
        pitch = self.probabilities(0.)
        head.session.run.return_value = [np.full((1, 1, 1, 212), np.nan, np.float32),
                                         self.probabilities(.95, .05), pitch, pitch]
        with self.assertRaises(ValueError):
            head.infer(tensor=valid)


if __name__ == "__main__":
    unittest.main()
