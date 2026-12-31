import io
import os
import struct
import sys
from pathlib import Path
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_face_worker import packet, read_layout, serve


class EffectFaceTest(unittest.TestCase):
    def setUp(self):
        self.face = dict(faces=np.tile([.25, .75], (1, 106, 1)),
                         metadata=dict(yaw=[1], pitch=[2]), rolls=[3])

    def test_managed_progress_marks_lazy_style_once_before_arbitrary_payloads(self):
        from unittest.mock import Mock, patch
        from effect_style_session import StyleSession

        source = io.BytesIO((b"F" + bytes(4)) * 2 + b"RF" + bytes(4))
        sink = io.BytesIO()
        with patch.dict(os.environ, QCUT_EFFECT_LANDMARK_PROTOCOL="1", QCUT_EFFECT_STYLE_BACKEND="cpu"), \
                patch.object(sys, "argv", ["worker", "--managed-frames", "--portrait-mode", "aged"]), \
                patch.object(sys, "stdout", buffer=sink), patch("effect_style_session.cpu_session") as create, \
                patch("importlib.import_module") as preload:
            session = StyleSession(data=b"model", aged=True)
            create.return_value.run.return_value = b"BCDR"
            detect = Mock()
            detect.side_effect = lambda **kwargs: (b"lead" if detect.call_count == 1 else session.run([], {}))
            serve(source=source, sink=sink, width=1, height=1, managed=True, detect=detect, encode=bytes)
        self.assertEqual(sink.getvalue(), b"BDleadCDBCDRRDBCDR")
        detect.reset.assert_called_once_with()
        preload.assert_called_once_with("cv2")
        create.assert_called_once()

    def test_progress_requires_managed_opt_in_and_a_frame_command(self):
        from unittest.mock import patch

        for enabled, managed, request, expected in (
                ("1", True, b"", b""),
                ("1", False, bytes(4), b"BCD"),
                ("0", True, b"F" + bytes(4), b"BCD"),
                ("1", True, b"F" + bytes(4), b"BDBCD")):
            sink = io.BytesIO()
            with patch.dict(os.environ, QCUT_EFFECT_LANDMARK_PROTOCOL=enabled):
                serve(source=io.BytesIO(request), sink=sink, width=1, height=1, managed=managed,
                      detect=lambda **kwargs: b"BCD", encode=bytes)
            self.assertEqual(sink.getvalue(), expected)

    def test_camera_preload_overlaps_empty_frames_without_mutating_pose(self):
        from threading import Event
        from unittest.mock import Mock, patch
        from effect_face_worker import defer_camera

        loading, release = Event(), Event()
        head = Mock()

        def load(module):
            self.assertEqual(module, "cv2")
            loading.set()
            self.assertTrue(release.wait(5))

        with patch("importlib.import_module", side_effect=load):
            try:
                pending = defer_camera(heads=(head,))
                self.assertTrue(loading.wait(5))
                self.assertFalse(pending.done())
                head.prepare.assert_not_called()
            finally:
                release.set()
            pending.result(timeout=5)
        head.prepare.assert_called_once_with()

    def test_deferred_layout_preserves_the_first_frame_command(self):
        for flags in (v for v in range(32) if v & 6 != 6):
            data = io.BytesIO(struct.pack("<HHB", 1080, 1920, flags) + b"S")
            self.assertEqual(read_layout(source=data), (1080, 1920, {
                "timeline": bool(flags & 1), "lumi": bool(flags & 2),
                "continuous_detection": bool(flags & 4), "multi_face": bool(flags & 8),
                "landmarks_only": bool(flags & 16),
            }))
            self.assertEqual(data.read(), b"S")
        self.assertIsNone(read_layout(source=io.BytesIO()))

    def test_track_header_negotiation_requires_both_landmark_slots(self):
        for flags in (32, 48, 62, 64):
            with self.assertRaisesRegex(ValueError, "flags"):
                read_layout(source=io.BytesIO(struct.pack("<HHB", 4, 4, flags)))
        _, _, layout = read_layout(source=io.BytesIO(struct.pack("<HHB", 4, 4, 60)))
        self.assertTrue(all(layout[k] for k in ("multi_face", "landmarks_only", "continuous_detection", "track_ids")))

    def test_scene_layout_and_cold_flags_agree_without_consuming_the_first_frame(self):
        from effect_face_worker import scene_flag
        for slot, scene in enumerate(("sprite", "vertical", "portrait"), start=1):
            tag = slot << 6
            source = io.BytesIO(struct.pack("<HHB", 1080, 1920, tag | 3) + b"F")
            _, _, layout = read_layout(source=source)
            self.assertEqual(layout["scene"], scene)
            self.assertEqual(scene_flag(flags=["--scene-camera", scene]), scene)
            self.assertEqual(source.read(), b"F")
            for invalid in (0, 1, 2, 7, 19, 35):
                with self.assertRaisesRegex(ValueError, "flags"):
                    read_layout(source=io.BytesIO(struct.pack("<HHB", 640, 480, tag | invalid)))
        for extra in ([], ["invalid"], ["sprite", "--scene-camera", "vertical"]):
            with self.assertRaisesRegex(ValueError, "scene camera"):
                scene_flag(flags=["--scene-camera", *extra])

    def test_portrait_detector_matches_the_authored_blit(self):
        from effect_face_worker import effect_algorithm_size
        for width, height, expected in [(480, 640, (350, 467)), (1080, 1920, (262, 467)),
                                        (224, 440, (224, 440)), (360, 960, (240, 640))]:
            self.assertEqual(effect_algorithm_size(width=width, height=height, lumi=True, portrait=True), expected)

    def test_slot_tags_can_accompany_full_camera_samples(self):
        _, _, layout = read_layout(source=io.BytesIO(struct.pack("<HHB", 16, 24, 43)))
        self.assertTrue(layout["multi_face"] and layout["track_ids"] and layout["lumi"])
        self.assertFalse(layout["landmarks_only"])

    def test_managed_layout_marker_is_flushed_after_preparation_before_read(self):
        from unittest.mock import Mock, patch
        from effect_face_worker import main

        for enabled, marker in (("1", b"L"), ("0", b"")):
            args = ["worker", "0", "0", "/unused", "--managed-frames", "--await-layout"]
            source = io.BytesIO(struct.pack("<HHB", 1, 1, 0) + b"F" + bytes(4))
            sink = Mock(wraps=io.BytesIO())

            def prepare_camera(**kwargs):
                self.assertEqual(sink.getvalue(), b"")

            def accept_layout(*, source):
                prepare.assert_called_once()
                self.assertEqual(sink.getvalue(), marker)
                self.assertEqual(sink.flush.call_count, len(marker))
                return read_layout(source=source)

            with self.subTest(enabled=enabled), patch.dict(os.environ, QCUT_EFFECT_LANDMARK_PROTOCOL=enabled), \
                    patch.object(sys, "argv", args), patch.object(sys, "stdin", buffer=source), \
                    patch.object(sys, "stdout", buffer=sink), \
                    patch("effect_face_worker.prepare_camera", side_effect=prepare_camera) as prepare, \
                    patch("effect_face_worker.specialized_models", return_value=False), \
                    patch("effect_face_worker.reader", return_value=Mock(return_value=None)), \
                    patch("effect_face_worker.read_layout", side_effect=accept_layout):
                main()
            self.assertEqual(sink.getvalue(), (b"LBD" if marker else b"") + bytes(216 * 4))

    def test_landmarks_only_layout_does_not_load_camera_geometry(self):
        from unittest.mock import Mock, patch
        from effect_face_worker import main

        source = io.BytesIO(struct.pack("<HHB", 1, 1, 19) + b"F" + bytes(4))
        sink = io.BytesIO()
        with patch.object(sys, "argv", ["worker", "0", "0", "/unused", "--managed-frames",
                                        "--await-layout", "--face-camera"]), \
                patch.object(sys, "stdin", buffer=source), patch.object(sys, "stdout", buffer=sink), \
                patch("effect_face_worker.reader", return_value=Mock(return_value=None)) as build, \
                patch("effect_face_worker.prepare_camera"), \
                patch("effect_face_worker.specialized_models", return_value=False), \
                patch("effect_face_camera.load_camera") as load:
            main()
        load.assert_not_called()
        self.assertEqual(sink.getvalue(), bytes(216 * 4))
        self.assertTrue(build.call_args.kwargs["lumi"])
        self.assertTrue(build.call_args.kwargs["timeline"])
        self.assertNotIn("landmarks_only", build.call_args.kwargs)

    def test_base_alignment_reservation_skips_the_specialized_ssd(self):
        from unittest.mock import Mock, patch
        from effect_face_worker import main

        args = ["worker", "0", "0", "/unused", "--managed-frames", "--await-layout", "--base-alignment", "--effect-models", "models"]
        source = io.BytesIO(struct.pack("<HHB", 1, 1, 29) + b"F" + bytes(4))
        sink = io.BytesIO()
        with patch.object(sys, "argv", args), patch.object(sys, "stdin", buffer=source), \
                patch.object(sys, "stdout", buffer=sink), patch("effect_face_worker.prepare_camera"), \
                patch("effect_face_worker.reader", return_value=Mock(return_value=None)) as build, \
                patch("effect_face_worker.managed_face_root", return_value=Path("models")), \
                patch("effect_face_worker.capture_models", side_effect=AssertionError):
            main()
        self.assertEqual(sink.getvalue(), bytes(216 * 8))
        self.assertTrue(build.call_args.kwargs["base_alignment"])
        self.assertTrue(build.call_args.kwargs["continuous_detection"])
        self.assertIsNone(build.call_args.kwargs["prepared"])
        with patch.object(sys, "argv", args[:-2]), self.assertRaisesRegex(ValueError, "managed landmarks"):
            main()
        for flag in ("--face-camera", "--detail-models", "--focus-models", "--avatar-models"):
            with patch.object(sys, "argv", [*args, flag]), self.assertRaisesRegex(ValueError, "managed landmarks"):
                main()

    def test_managed_files_never_mix_with_the_base_runtime(self):
        from tempfile import TemporaryDirectory
        from effect_face_alignment import MODEL_SHA256
        from effect_face_camera import CALIBRATION
        from effect_face_ssd import MODEL_FILENAME
        from effect_face_worker import managed_face_root

        flag = "--effect-models"
        self.assertIsNone(managed_face_root(flags=["--face-camera"]))
        with TemporaryDirectory() as folder:
            pack = Path(folder) / "models"
            pack.mkdir()
            args = [flag, str(pack)]
            for invalid in ([flag], [flag, "relative"], args * 2, args):
                with self.subTest(flags=invalid), self.assertRaises(ValueError):
                    managed_face_root(flags=invalid)
            (pack / CALIBRATION).touch()
            with self.assertRaises(ValueError):
                managed_face_root(flags=args)
            for filename, _ in MODEL_SHA256.values():
                (pack / filename).touch()
            with self.assertRaises(ValueError):
                managed_face_root(flags=args)
            (pack / MODEL_FILENAME).touch()
            self.assertEqual(managed_face_root(flags=args), pack)
            alias = Path(folder) / "alias"
            alias.symlink_to(pack, target_is_directory=True)
            with self.assertRaises(ValueError):
                managed_face_root(flags=[flag, str(alias)])
            (pack / CALIBRATION).unlink()
            (pack / CALIBRATION).symlink_to(pack / MODEL_FILENAME)
            with self.assertRaises(ValueError):
                managed_face_root(flags=args)

    def test_managed_capture_uses_separate_models_for_direct_and_deferred_poses(self):
        from unittest.mock import Mock, patch
        from effect_face_worker import main

        for deferred in (False, True):
            flags = ["--managed-frames", "--face-camera", "--effect-models", "/models"]
            data = b"F" + bytes(4)
            if deferred:
                flags.append("--await-layout")
                data = struct.pack("<HHB", 1, 1, 0) + data
            root = Path("/runtime/research")
            with self.subTest(deferred=deferred), \
                    patch.object(sys, "argv", ["worker", "1", "1", str(root), *flags]), \
                    patch.object(sys, "stdin", buffer=io.BytesIO(data)), \
                    patch.object(sys, "stdout", buffer=io.BytesIO()), \
                    patch("effect_face_worker.reader", return_value=Mock(return_value=None)) as build, \
                    patch("effect_face_worker.managed_face_root", return_value=Path("/models")), \
                    patch("effect_face_worker.capture_models", return_value=(Mock(), {})) as capture, \
                    patch("effect_face_worker.prepare_camera"), \
                    patch("effect_face_camera.load_camera", return_value=None) as load:
                main()
            self.assertEqual(load.call_args.kwargs["root"], Path("/models"))
            self.assertEqual(build.call_args.kwargs["root"], root)
            self.assertEqual(build.call_args.kwargs["model_root"], Path("/models"))
            if deferred:
                capture.assert_called_once_with(root=Path("/models"))
            else:
                capture.assert_not_called()

    def test_single_subject_capture_negotiates_only_landmarks_or_crowd_surface(self):
        from effect_face_worker import detail_layout, reader

        flags = ["--managed-frames", "--detail-models", "detail", "--effect-models", "models"]
        mesh = ["--mesh-models", "mesh"]
        self.assertEqual(detail_layout(flags=flags + ["--single-landmarks"]), (None, False, None, "single"))
        self.assertEqual(detail_layout(flags=flags + mesh + ["--single-surface"]),
                         ("mesh", False, None, "single_surface"))
        for invalid in (["--single-surface"], mesh + ["--single-landmarks"],
                        ["--single-landmarks", "--face-camera"], mesh + ["--single-surface", "--face-surfaces"]):
            with self.subTest(flags=invalid), self.assertRaises(ValueError):
                detail_layout(flags=flags + invalid)
        with self.assertRaisesRegex(ValueError, "paired capture"):
            reader(root=Path("/unused"), width=480, height=640, single_face=True)

    def test_single_detail_packet_uses_primary_points_without_a_pose_solver(self):
        from unittest.mock import Mock, patch
        from effect_face_worker import main

        args = ["worker", "480", "640", "/runtime", "--managed-frames", "--detail-models", "detail",
                "--effect-models", "/models", "--single-landmarks"]
        with patch.object(sys, "argv", args), patch("effect_face_worker.serve") as serve_frames, \
                patch("effect_face_worker.managed_face_root", return_value=Path("/models")), \
                patch("effect_face_worker.reader", return_value=Mock()) as build, \
                patch("effect_face_worker.capture_camera") as camera:
            main()
        camera.assert_not_called()
        self.assertTrue(build.call_args.kwargs["single_face"])
        encode = serve_frames.call_args.kwargs["encode"]
        self.assertEqual(encode(None), bytes(216 * 4))
        self.assertEqual(encode([]), bytes(216 * 4))
        self.assertEqual(encode([self.face]), packet(result=self.face, width=480, height=640))

    def test_deferred_layout_rejects_bad_sizes_and_ambiguous_detector_modes(self):
        for layout in ((0, 1080, 0), (4097, 1, 0), (1920, 1081, 0), (1, 1, 6), (1, 1, 22), (1, 1, 32)):
            with self.subTest(layout=layout), self.assertRaises(ValueError):
                read_layout(source=io.BytesIO(struct.pack("<HHB", *layout)))
        with self.assertRaises(EOFError):
            read_layout(source=io.BytesIO(bytes(4)))

    def test_pixels_pose_and_loss(self):
        results = iter([self.face, None])
        sink = io.BytesIO()
        serve(source=io.BytesIO(bytes(2 * 8 * 16 * 4)), sink=sink, width=8, height=16,
              detect=lambda **_: next(results))
        a, b = np.frombuffer(sink.getvalue(), "<f4").reshape(2, 216)
        np.testing.assert_equal(a, [1] + [2, 4] * 106 + [1, 2, 3])
        np.testing.assert_equal(b, np.zeros_like(a))

    def test_invalid_face(self):
        for points in (np.zeros((2, 106, 2)), np.full((1, 106, 2), np.nan)):
            with self.assertRaises(ValueError):
                packet(result={**self.face, "faces": points}, width=8, height=16)

    def test_incomplete_input(self):
        with self.assertRaises(EOFError):
            serve(source=io.BytesIO(b"abc"), sink=io.BytesIO(), width=1, height=1,
                  detect=lambda **_: None)


class TrackedPropsTest(unittest.TestCase):
    def setUp(self):
        from unittest.mock import Mock, patch
        import body_video_face_sequence as video

        self.rgba = np.zeros((100, 100, 4), np.uint8)
        self.engines = []
        self.detector = Mock()
        self.detector.detect.return_value = {"rects": np.array([[10, 10, 20, 30]], np.float32)}

        def setup(sequence, *, runtime):
            sequence.root, sequence.assets, sequence.models = runtime / "research", {}, {}
            sequence.detector = self.detector
            sequence.reset()

        def seed(*, box, **kwargs):
            points = np.linspace(box[:2], box[:2] + box[2:], 106, dtype=np.float32)
            heads = {"prob": np.array([.05, .95, 0]), "fc_yaw": np.array([5]), "fc_pitch": np.array([-8])}
            result = {"points": points, "tracked": points}
            engine = Mock()
            engine.process.return_value = {**result, "heads": {120: heads}}
            self.engines.append(engine)
            return engine, {**result, "heads": {160: heads}}, {"mode": "update"}, (100, 100)

        self.addCleanup(patch.stopall)
        patch.object(video.BodyVideoFaceSequence, "__init__", setup).start()
        patch.object(video, "start_video_face", side_effect=seed).start()

    def detector_for(self, *, timeline):
        from effect_face_worker import reader
        return reader(root=Path("/unused/research"), width=100, height=100, timeline=timeline)

    def test_explicit_base_tracking_checks_each_frame_without_an_extra_seed(self):
        from unittest.mock import patch
        from effect_face_worker import reader

        with patch("effect_face_worker.specialized_models", side_effect=AssertionError):
            detect = reader(root=Path("/unused/research"), width=100, height=100, timeline=True,
                            multi_face=True, continuous_detection=True, base_alignment=True, model_root=Path("/unused"))
            for index in range(3):
                self.assertIsNotNone(detect(rgba=self.rgba))
                self.assertEqual(self.detector.detect.call_count, index + 1)
            detect.reset()
            self.assertIsNotNone(detect(rgba=self.rgba))
            self.assertEqual(self.detector.detect.call_count, 4)

    def test_base_alignment_requires_the_partial_model_and_rejects_detail(self):
        from effect_face_worker import reader

        for options in ({}, dict(model_root=Path("/unused"), prepared=object()),
                        dict(model_root=Path("/unused"), detail_root=Path("/unused"))):
            with self.subTest(options=options), self.assertRaisesRegex(ValueError, "managed partial-face"):
                reader(root=Path("/unused"), width=100, height=100, base_alignment=True, **options)

    def test_first_empty_capture_prepares_once_across_resets_and_joins_before_pose(self):
        from unittest.mock import patch
        from effect_face_worker import reader

        with patch("effect_face_worker.defer_camera") as defer:
            detect = reader(root=Path("/unused/research"), width=100, height=100, warm_camera=True)
            self.assertIsNone(detect(rgba=self.rgba))
            defer.assert_called_once_with(heads=())
            defer.return_value.result.assert_not_called()
            detect.reset()
            self.assertIsNone(detect(rgba=self.rgba))
            self.assertIsNotNone(detect(rgba=self.rgba))
            self.assertIsNotNone(detect(rgba=self.rgba))
            defer.assert_called_once()
            defer.return_value.result.assert_called_once_with()

    def test_visible_first_frame_and_ordinary_landmarks_do_not_start_background_work(self):
        from unittest.mock import patch
        from effect_face_worker import reader

        with patch("effect_face_worker.defer_camera") as defer:
            self.assertIsNone(self.detector_for(timeline=False)(rgba=self.rgba))
            detect = reader(root=Path("/unused/research"), width=100, height=100,
                            warm_camera=True, timeline=True)
            self.assertIsNotNone(detect(rgba=self.rgba))
            defer.assert_not_called()

    def test_camera_initialization_failure_surfaces_on_first_face(self):
        from unittest.mock import patch
        from effect_face_worker import reader

        with patch("effect_face_worker.defer_camera") as defer:
            defer.return_value.result.side_effect = ImportError("camera unavailable")
            detect = reader(root=Path("/unused/research"), width=100, height=100, warm_camera=True)
            self.assertIsNone(detect(rgba=self.rgba))
            with self.assertRaisesRegex(ImportError, "camera unavailable"):
                detect(rgba=self.rgba)

    def test_video_keeps_pose_history_and_reacquires_at_detector_tick(self):
        from body_face_policy import RejectedVideoFace

        detect = self.detector_for(timeline=False)
        self.assertIsNone(detect(rgba=self.rgba))
        first = detect(rgba=self.rgba)
        second = detect(rgba=self.rgba)
        self.assertLess(second["metadata"]["yaw"][0], first["metadata"]["yaw"][0])
        self.engines[0].process.side_effect = RejectedVideoFace("lost", details={})
        self.assertIsNone(detect(rgba=self.rgba))
        self.assertEqual(self.detector.detect.call_count, 1)
        self.assertIsNone(detect(rgba=self.rgba))
        self.assertEqual(self.detector.detect.call_count, 2)
        reacquired = detect(rgba=self.rgba)
        np.testing.assert_equal(reacquired["metadata"]["yaw"], first["metadata"]["yaw"])

    def test_timeline_publishes_first_tracked_subject_without_blank_preview(self):
        self.detector.detect.return_value = {"rects": np.array([[10, 10, 20, 30], [60, 10, 20, 30]], np.float32)}
        face = self.detector_for(timeline=True)(rgba=self.rgba)
        self.assertEqual(len(self.engines), 2)
        self.assertEqual(face["faces"].shape, (1, 106, 2))
        self.assertLess(face["faces"][0, :, 0].max(), .5)


class EffectCameraTest(unittest.TestCase):
    def setUp(self):
        self.face = dict(faces=np.tile([.25, .75], (1, 106, 1)),
                         metadata=dict(yaw=[1], pitch=[2]), rolls=[3], identifier=4)

    def test_camera_appends_transform_without_changing_legacy_packet(self):
        def camera(*, points):
            np.testing.assert_array_equal(points, np.tile([2, 4], (106, 1)))
            points.fill(0)
            return np.arange(12, dtype=np.float64)

        legacy = packet(result=self.face, width=8, height=16)
        extended = packet(result=self.face, width=8, height=16, camera=camera)
        self.assertEqual(len(legacy), 216 * 4)
        self.assertEqual(extended[:len(legacy)], legacy)
        np.testing.assert_array_equal(np.frombuffer(extended[len(legacy):], "<f4"), np.arange(12))

    def test_reset_when_subject_lost_or_replaced(self):
        from unittest.mock import Mock

        camera = Mock(return_value=np.ones(12))
        results = iter([self.face, self.face, {**self.face, "identifier": 7}, None, self.face])
        sink = io.BytesIO()
        serve(source=io.BytesIO(bytes(5 * 8 * 16 * 4)), sink=sink, width=8, height=16,
              detect=lambda **_: next(results), camera=camera)
        frames = np.frombuffer(sink.getvalue(), "<f4").reshape(5, 228)
        np.testing.assert_array_equal(frames[3], np.zeros(228))
        np.testing.assert_array_equal(frames[:, -1], [1, 1, 1, 0, 1])
        self.assertEqual([i for i, c in enumerate(camera.call_args_list)
                          if c.kwargs["points"] is None], [2, 4])

    def test_missing_camera_output_is_zero_and_invalid_pose_fails(self):
        from unittest.mock import Mock

        part = packet(result=self.face, width=8, height=16, camera=Mock(return_value=None))
        self.assertEqual(part[-48:], bytes(48))
        self.assertNotEqual(part[:864], bytes(864))
        for pose in (np.ones(11), np.ones((3, 4)), np.full(12, np.nan)):
            with self.assertRaisesRegex(ValueError, "camera"):
                packet(result=self.face, width=8, height=16, camera=Mock(return_value=pose))


class EffectFaceGeometryTest(unittest.TestCase):
    def test_native_algorithm_extents(self):
        from effect_face_worker import effect_algorithm_size

        for (width, height), expected in {
            (1080, 1920): (128, 227),
            (1920, 1080): (398, 224),
            (480, 640): (168, 224),
            (640, 480): (298, 224),
            (640, 640): (224, 224),
            (1080, 1919): (128, 227),
            (480, 848): (128, 226),
            (853, 480): (398, 224),
            (150, 225): (149, 224),
            (127, 480): (127, 480),
            (130, 223): (130, 223),
            (300, 208): (300, 208),
            (84, 126): (84, 126),
        }.items():
            with self.subTest(width=width, height=height):
                self.assertEqual(effect_algorithm_size(width=width, height=height), expected)

    def test_algorithm_pixels_enter_detector_without_double_scaling(self):
        from unittest.mock import patch

        import body_video_face_sequence as video
        from algorithm_frame import resize_rgba
        from effect_face_worker import reader

        source = np.random.default_rng(22).integers(0, 256, (1920, 1080, 4), dtype=np.uint8)
        with patch.object(video.BodyVideoFaceSequence, "__init__", return_value=None), \
             patch.object(video.BodyVideoFaceSequence, "update", return_value=(None, {})) as update:
            detect = reader(root=Path("/unused/research"), width=1080, height=1920)
            self.assertIsNone(detect(rgba=source))
        np.testing.assert_array_equal(update.call_args.kwargs["algorithm"],
                                      resize_rgba(frame=source, size=(128, 227)))


class OptionalDetectorTest(unittest.TestCase):
    def test_selection_requires_complete_bundle(self):
        from tempfile import TemporaryDirectory
        from effect_face_worker import specialized_models
        from effect_face_ssd import MODEL_FILENAME
        from effect_face_alignment import MODEL_SHA256

        with TemporaryDirectory() as directory:
            root = Path(directory)
            self.assertFalse(specialized_models(root=root))
            detector = root / MODEL_FILENAME
            detector.touch()
            with self.assertRaisesRegex(ValueError, 'incomplete'):
                specialized_models(root=root)
            for name, _ in MODEL_SHA256.values():
                (root / name).touch()
            self.assertTrue(specialized_models(root=root))
            detector.unlink()
            try:
                detector.symlink_to(root / 'missing')
            except OSError:
                self.skipTest("Symlinks unavailable")
            with self.assertRaisesRegex(ValueError, 'incomplete'):
                specialized_models(root=root)

    def test_lumi_uses_its_own_capture_size_independent_of_timeline_warmup(self):
        from effect_face_worker import effect_algorithm_size
        for canvas, expected in [
            ((480, 640), (480, 640)), ((1080, 1920), (360, 640)), ((1920, 1080), (1137, 640)),
            ((359, 1080), (359, 1080)), ((384, 1024), (360, 960)),
        ]:
            with self.subTest(canvas=canvas):
                self.assertEqual(effect_algorithm_size(width=canvas[0], height=canvas[1], lumi=True), expected)


class ManagedFrameTest(unittest.TestCase):
    def test_commands_keep_canvas_coordinates_and_reset_both_histories(self):
        from unittest.mock import Mock

        face = dict(faces=np.tile([.25, .75], (1, 106, 1)),
                    metadata=dict(yaw=[1], pitch=[2]), rolls=[3], identifier=1)
        detect = Mock(side_effect=[face, {**face, "identifier": 2}])
        camera = Mock(return_value=None)
        sink = io.BytesIO()
        data = b'S' + bytes(128 * 224 * 4) + b'RF' + bytes(256 * 448 * 4)
        serve(source=io.BytesIO(data), sink=sink, width=256, height=448,
              detect=detect, camera=camera, managed=True)
        self.assertEqual([c.kwargs['rgba'].shape for c in detect.call_args_list],
                         [(224, 128, 4), (448, 256, 4)])
        detect.reset.assert_called_once_with()
        self.assertEqual([c.kwargs['points'] is None for c in camera.call_args_list],
                         [False, True, False])
        frame = packet(result=face, width=256, height=448, camera=lambda **_: None)
        self.assertEqual(sink.getvalue(), frame + b'R' + frame)

    def test_unknown_and_truncated_commands_fail_without_a_packet(self):
        for stream, error in [(b'!', ValueError), (b'S', EOFError), (b'Fabc', EOFError)]:
            with self.subTest(stream=stream):
                sink = io.BytesIO()
                with self.assertRaises(error):
                    serve(source=io.BytesIO(stream), sink=sink, width=4, height=4,
                          detect=lambda **_: None, managed=True)
                self.assertEqual(sink.getvalue(), b'')


class MultiFaceTest(unittest.TestCase):
    def setUp(self):
        self.face = dict(faces=np.tile([.25, .75], (1, 106, 1)),
                         metadata=dict(yaw=[1], pitch=[2]), rolls=[3], identifier=4)
        self.other = {**self.face, "identifier": 7, "rolls": [5]}

    def test_lumi_single_output_advances_hidden_cameras_and_drops_lost_ids(self):
        from unittest.mock import Mock

        class Camera:
            def __call__(self, *, points):
                self.age = 0 if points is None else self.age + 1
                return np.full(12, self.age)

        peers = [{**self.other, "identifier": i} for i in range(5, 9)]
        group = {**self.face, "camera_peers": peers}
        last = peers[-1]
        detect = Mock(side_effect=[group, group, last, self.face, last, None, last, group, last])
        frame = b'F' + bytes(4)
        source = io.BytesIO(frame * 8 + b'R' + frame)
        sink = io.BytesIO()
        serve(source=source, sink=sink, width=1, height=1, detect=detect, camera=Camera(),
              managed=True, lumi=True)
        stride = 228 * 4
        raw = sink.getvalue()
        self.assertEqual(len(raw), stride * 9 + 1)
        self.assertEqual(raw[8*stride:8*stride+1], b'R')
        data = np.frombuffer(raw[:8*stride] + raw[-stride:], "<f4").reshape(9, 228)
        np.testing.assert_array_equal(data[:, 216], [1, 2, 3, 1, 1, 0, 1, 1, 1])
        np.testing.assert_array_equal(data[:, 215], [3, 3, 5, 3, 5, 0, 5, 3, 5])
        detect.reset.assert_called_once_with()

    def test_single_output_rejects_duplicate_or_excess_camera_peers(self):
        for peers in [[self.face], [{**self.face, "identifier": i} for i in range(5, 10)]]:
            sink = io.BytesIO()
            with self.assertRaisesRegex(ValueError, "slots"):
                serve(source=io.BytesIO(bytes(4)), sink=sink, width=1, height=1, lumi=True,
                      camera=lambda **_: None, detect=lambda **_: {**self.face, "camera_peers": peers})
            self.assertFalse(sink.getvalue())

    def test_secondary_keeps_camera_on_promotion_and_resets_on_managed_reuse(self):
        from unittest.mock import Mock

        class Camera:
            age = 0

            def __call__(self, *, points):
                self.age = self.age + 1 if points is not None else 0
                return np.full(12, self.age)

        detect = Mock(side_effect=[[self.face, self.other], [self.other], [self.other], None])
        source = io.BytesIO((b'F' + bytes(4)) * 2 + b'R' + (b'F' + bytes(4)) * 2)
        sink = io.BytesIO()
        serve(source=source, sink=sink, width=1, height=1, detect=detect, camera=Camera(),
              managed=True, multi_face=True)
        sink.seek(0)

        def read():
            return np.frombuffer(sink.read(2 * 228 * 4), "<f4").reshape(2, 228)

        both, one = read(), read()
        np.testing.assert_equal(both[:, 215], [3, 5])
        np.testing.assert_equal(both[:, -1], [1, 1])
        np.testing.assert_equal(one[:, -1], [2, 0])
        self.assertFalse(one[1].any())
        self.assertEqual(sink.read(1), b'R')
        np.testing.assert_equal(read()[:, -1], [1, 0])
        self.assertFalse(read().any())
        self.assertEqual(sink.read(), b'')

    def test_dual_capture_rotates_landscape_detector_extent(self):
        from effect_face_worker import effect_algorithm_size
        for width, height, expected in [(960, 640, (640, 426)), (1024, 768, (640, 480)),
                                        (1920, 1080, (640, 360)), (1080, 1920, (360, 640))]:
            self.assertEqual(effect_algorithm_size(width=width, height=height, lumi=True, multi_face=True), expected)

    def test_tagged_slots_follow_promotion_without_reusing_zero_as_an_empty_slot(self):
        first = {**self.face, "identifier": 0}
        second = {**self.other, "identifier": 4}
        subjects = iter([[first, second], [second], []])
        sink = io.BytesIO()
        serve(source=io.BytesIO(bytes(12)), sink=sink, width=1, height=1,
              detect=lambda **_: next(subjects), multi_face=True, track_ids=True)
        a = packet(result=first, width=1, height=1)
        b = packet(result=second, width=1, height=1)
        self.assertEqual(sink.getvalue(), struct.pack("<II", 1, 5) + a + b
                         + struct.pack("<II", 5, 0) + b + bytes(len(a)) + bytes(8 + 2 * len(a)))

    def test_rejects_unsupported_tracking_layouts_without_writing_partial_packets(self):
        for options in (dict(), dict(camera=lambda **_: None),
                        dict(multi_face=True, encode=lambda _: b"")):
            sink = io.BytesIO()
            with self.assertRaisesRegex(ValueError, "protocol"):
                serve(source=io.BytesIO(bytes(4)), sink=sink, width=1, height=1,
                      detect=lambda **_: [self.face], track_ids=True, **options)
            self.assertEqual(sink.getvalue(), b"")
        for ident in (-1, 0xffffffff):
            sink = io.BytesIO()
            with self.assertRaisesRegex(ValueError, "identifiers"):
                serve(source=io.BytesIO(bytes(4)), sink=sink, width=1, height=1,
                      detect=lambda **_: [{**self.face, "identifier": ident}], multi_face=True, track_ids=True)
            self.assertEqual(sink.getvalue(), b"")

    def test_tagged_camera_keeps_its_pose_and_padded_second_record(self):
        sink = io.BytesIO()
        pose = np.arange(12, dtype=np.float32)
        serve(source=io.BytesIO(bytes(4)), sink=sink, width=1, height=1,
              detect=lambda **_: [self.other], multi_face=True, track_ids=True,
              camera=lambda **_: pose)
        tag = struct.pack("<II", 8, 0)
        first = packet(result=self.other, width=1, height=1)
        self.assertEqual(sink.getvalue(), tag + first + pose.tobytes() + bytes(228 * 4))

    def test_without_camera_or_secondary(self):
        sink = io.BytesIO()
        serve(source=io.BytesIO(bytes(4)), sink=sink, width=1, height=1,
              detect=lambda **_: [self.face], multi_face=True)
        self.assertEqual(sink.getvalue(), packet(result=self.face, width=1, height=1) + bytes(216 * 4))

    def test_duplicate_or_excess_slots_do_not_write_partial_frames(self):
        for faces in [[self.face, self.face], [self.face, self.other, {**self.face, "identifier": 9}]]:
            sink = io.BytesIO()
            with self.assertRaisesRegex(ValueError, 'slots'):
                serve(source=io.BytesIO(bytes(4)), sink=sink, width=1, height=1,
                      detect=lambda **_: faces, multi_face=True)
            self.assertFalse(sink.getvalue())
