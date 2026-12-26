import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_avatar import (
    AvatarCrop, AvatarDriver, AvatarMotion, AvatarReader, DriverLandmarks, MODEL_FILENAME,
    avatar_folder, crop_matrix, drive_expressions, pair_expressions, restore_landmarks,
)
from effect_face_worker import serve


def anchors(offset=0):
    points = np.zeros((106, 2), np.float32)
    points[[55, 58, 84, 90]] = np.array([[32, 25], [64, 25], [34, 60], [62, 60]]) + offset
    return points


class AvatarTest(unittest.TestCase):
    def test_anchor_midpoints_and_inverse_pixel_endpoints(self):
        points = anchors()
        warp = crop_matrix(landmarks=points)
        pairs = points[[55, 58, 84, 90]].reshape(2, 2, 2).mean(axis=1)
        projected = pairs @ warp[:, :2].T + warp[:, 2]
        np.testing.assert_allclose(projected, [[128, 256*5/14], [128, 256*9/14]], atol=2e-5)
        restored = restore_landmarks(prediction=projected/255, matrix=warp)
        np.testing.assert_allclose(restored, pairs, atol=1e-5)
        with self.assertRaises(ValueError):
            crop_matrix(landmarks=np.zeros_like(points))
        with self.assertRaises(ValueError):
            restore_landmarks(prediction=projected, matrix=np.zeros_like(warp))

    def test_avatar_input_is_signed_bgr_and_ignores_alpha(self):
        driver = AvatarDriver.__new__(AvatarDriver)
        driver.crop = Mock()
        driver.crop.step.return_value = (np.eye(2, 3, dtype=np.float32), 1)
        driver.session = Mock()
        driver.session.run.side_effect = RuntimeError("stop after preprocessing")
        pixels = np.random.default_rng(41).integers(256, size=(256, 256, 4), dtype=np.uint8)
        expected = pixels[None, :, :, 2::-1].astype(np.int16) - 128
        with self.assertRaisesRegex(RuntimeError, "stop after preprocessing"):
            driver.step(rgba=pixels, landmarks=anchors(), identifier=42)
        tensor = driver.session.run.call_args.args[1]["data"]
        self.assertEqual(tensor.dtype, np.int16)
        self.assertTrue(tensor.flags.c_contiguous)
        np.testing.assert_array_equal(tensor, expected)

    def test_cropping_changes_identity_after_the_current_sample(self):
        crop = AvatarCrop()
        for j in range(3):
            _, weight = crop.step(landmarks=anchors(j), identifier=0)
            self.assertEqual(weight, 1)
        self.assertEqual((crop.clock, crop.count), (2, 1))
        switched, weight = crop.step(landmarks=anchors(3), identifier=2)
        self.assertLess(weight, 1)
        self.assertFalse(np.array_equal(switched, crop_matrix(landmarks=anchors(3))))
        self.assertEqual((crop.clock, crop.count), (0, 2))
        matrix, _ = crop.step(landmarks=anchors(4), identifier=2)
        np.testing.assert_array_equal(matrix, crop_matrix(landmarks=anchors(4)))
        self.assertEqual((crop.clock, crop.count), (1, 2))
        for j in range(130):
            crop.step(landmarks=anchors(), identifier=2)
        self.assertEqual(crop.clock, 100)
        self.assertEqual(crop.count, 132)

    def test_temporal_landmark_filter_reseeds_after_a_subject_switch(self):
        tracker = DriverLandmarks(size=(360, 640))
        a = np.zeros((240, 2), np.float32)
        tracker.step(points=a, clock=0)
        actual = tracker.step(points=a+15, clock=1)
        np.testing.assert_allclose(actual, 15*(1-np.exp(-1)), atol=1e-6)
        np.testing.assert_array_equal(tracker.step(points=a, clock=0), a)
        self.assertIsNone(tracker.delta)

    def test_opposing_directions_and_symmetric_lids(self):
        values = np.zeros(52, np.float32)
        values[[11, 2, 46, 45]] = [.4, .22, .18, .21]
        values[[12, 0, 35, 30]] = [.9, .5, .2, .3]
        values[[27, 38]] = [.6, .6]
        pair_expressions(values)
        self.assertEqual(values[2], np.float32(.4))
        self.assertEqual(values[0], values[12])
        drive_expressions(values)
        self.assertGreater(values[2], 0)
        self.assertEqual(values[45], 0)
        self.assertGreater(values[0], 0)
        self.assertEqual(values[30], 0)
        np.testing.assert_array_equal(values[[27, 38]], np.array([.6, .6], np.float32))

    def test_temporal_blend_keeps_unpaired_history_and_resets_at_reacquisition(self):
        motion = AvatarMotion()
        prediction = [np.zeros(n, np.float32) for n in (3, 2, 51, 1, 1, 480)]
        prediction[2][1] = .48
        motion.step(prediction=prediction, clock=1, rate=1.)
        self.assertEqual(motion.raw[1], np.float32(.48))
        prediction[2][1] = .5
        prediction[1][:] = .1
        prediction[3][0] = -.125
        motion.step(prediction=prediction, clock=2, rate=1.)
        self.assertTrue(.48 < motion.raw[1] < .5)
        np.testing.assert_array_equal(motion.translation, [0, 0])
        motion.step(prediction=prediction, clock=0, rate=0.)
        np.testing.assert_allclose(motion.translation, [.0125, .0125])
        self.assertEqual(motion.eye_range, (1., 0.))

    def test_driver_release_must_be_regular_complete_and_pinned(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            file = root / MODEL_FILENAME
            for n in (0, 5, 3100555):
                if n:
                    file.write_bytes(bytes(n))
                with self.assertRaises(ValueError):
                    AvatarDriver(root=root, size=(360, 640))
            file.rename(root / "other")
            file.symlink_to(root / "other")
            with self.assertRaises(ValueError):
                AvatarDriver(root=root, size=(360, 640))

    def test_compact_camera_starts_from_zero_on_every_frame(self):
        from effect_face_camera import FaceCamera
        rng = np.random.default_rng(13)
        camera = FaceCamera(width=480, height=640, indices=np.arange(51),
                            xyz=rng.normal(size=(51, 3)).astype("f"), scene="avatar-compact")
        points = rng.normal(size=(106, 2)).astype("f") + [200, 200]
        previous = []

        def solve(xyz, image, intrinsics, distortion, rvec, tvec, use_guess, *, flags):
            self.assertEqual((xyz.shape, image.shape), ((11, 3), (11, 2)))
            self.assertTrue(use_guess)
            self.assertFalse(rvec.any() or tvec.any())
            previous.append(np.copy(image))
            tvec[2, 0] = 15
            return True, rvec, tvec

        with patch("cv2.solvePnP", side_effect=solve):
            first = camera(points=points)
            second = camera(points=points)
        np.testing.assert_array_equal(first, second)
        self.assertEqual(first[-1], -15)
        self.assertEqual(len(previous), 2)

    def test_managed_flags_are_unambiguous(self):
        with tempfile.TemporaryDirectory() as tmp:
            flags = ["--managed-frames", "--avatar-models", tmp,
                     "--effect-models", tmp, "--face-camera"]
            self.assertEqual(avatar_folder(flags=flags), Path(tmp))
            self.assertEqual(avatar_folder(flags=flags + ["--camera-library", "lib"]), Path(tmp))
            for bad in (flags[:-1], flags + ["--multi-face"], flags + flags,
                        flags[:2] + ["."] + flags[3:], flags + ["--detail-models", tmp]):
                with self.assertRaises(ValueError):
                    avatar_folder(flags=bad)

    @patch("effect_avatar.AvatarDriver")
    def test_stream_encodes_authored_seed_tracked_face_loss_and_reset(self, driver):
        def subject(identifier):
            return dict(identifier=identifier, camera_points=anchors())

        detector = Mock(side_effect=[subject(0), subject(0), subject(2), subject(2), None, subject(0)])
        camera = Mock(return_value=np.arange(12, dtype=np.float32))
        effects = np.linspace(0, 1, 52, dtype=np.float32)
        driver.return_value.step.side_effect = [(effects, anchors(), flag) for flag in [False, True, False, True, False]]
        tracker = AvatarReader(folder=None, detect=detector, camera=camera,
                               size=(1, 1), width=1, height=1)
        frame = b"F" + bytes(4)
        source = io.BytesIO(frame*5 + b"R" + frame)
        sink = io.BytesIO()
        serve(source=source, sink=sink, width=1, height=1, managed=True,
              detect=tracker, encode=lambda value: value)
        sink.seek(0)
        packets = np.frombuffer(sink.read(260*5), "<f4").reshape(5, 65)
        np.testing.assert_array_equal(packets[:, 0], [1, 2, 1, 2, 0])
        np.testing.assert_array_equal(packets[0, 13:], effects)
        np.testing.assert_array_equal(packets[1, 13:], effects)
        self.assertFalse(packets[4].any())
        self.assertEqual(sink.read(1), b"R")
        self.assertEqual(sink.read(), packets[0].tobytes())
        self.assertEqual([c.kwargs["snap"] for c in camera.call_args_list
                          if "snap" in c.kwargs], [True, False])
        detector.reset.assert_called_once()
        driver.return_value.reset.assert_called_once()


if __name__ == "__main__":
    unittest.main()
