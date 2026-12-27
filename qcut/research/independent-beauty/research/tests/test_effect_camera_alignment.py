import io
import struct
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_face_worker import main, read_layout, serve


class CameraAlignmentTest(unittest.TestCase):
    flags = ["--managed-frames", "--panel-alignment", "--effect-models", "models", "--face-camera"]
    options = ["timeline", "--multi-face", "--lumi-face"]

    def capture(self, *, options=None, layout=None):
        flags = [*self.flags, *(self.options if options is None else options)]
        data = b""
        if layout is not None:
            flags = [*self.flags, "--await-layout"]
            data = struct.pack("<HHB", 48, 64, layout)
        argv = ["worker", "48", "64", "/base", *flags]
        with patch.object(sys, "argv", argv), patch.object(sys, "stdin", buffer=io.BytesIO(data)), \
                patch.object(sys, "stdout", buffer=io.BytesIO()), \
                patch.dict(sys.modules, body_video_face_sequence=Mock()), \
                patch("effect_face_worker.reader") as build, patch("effect_face_worker.serve") as serve, \
                patch("effect_face_worker.managed_face_root", return_value=Path("models")), \
                patch("effect_face_worker.capture_camera", return_value="camera"), \
                patch("effect_face_worker.capture_models", side_effect=AssertionError):
            main()
        self.assertTrue(build.call_args.kwargs["base_alignment"])
        self.assertTrue(build.call_args.kwargs["panel"])
        self.assertTrue(serve.call_args.kwargs["panel"])
        self.assertEqual(build.call_args.kwargs["model_root"], Path("models"))
        self.assertIsNone(build.call_args.kwargs["prepared"])
        self.assertEqual(serve.call_args.kwargs["camera"], "camera")
        self.assertTrue(serve.call_args.kwargs["multi_face"])
        return serve.call_args.kwargs["portrait"]

    def test_cold_and_deferred_packets_share_the_same_alignment(self):
        self.assertFalse(self.capture())
        self.assertFalse(self.capture(layout=11))
        self.assertTrue(self.capture(options=[*self.options, "--scene-camera", "portrait"]))
        self.assertTrue(self.capture(layout=203))

    def test_incompatible_tracking_modes_are_rejected_before_setup(self):
        for flag in ("--base-alignment", "--detail-models", "--focus-models", "--avatar-models",
                     "--panel-alignment", "--face-camera", "--track-ids"):
            with self.subTest(flag=flag), self.assertRaisesRegex(ValueError, "alignment requires"):
                self.capture(options=[*self.options, flag])
        for missing in ("--managed-frames", "--effect-models"):
            flags = [flag for flag in self.flags if flag != missing]
            with patch.object(sys, "argv", ["worker", "48", "64", "/base", *flags]), \
                    self.assertRaisesRegex(ValueError, "panel alignment requires"):
                main()

    def test_compact_vertical_cold_and_deferred_capture_match(self):
        common = ["--managed-frames", "--effect-models", "/models", "--face-camera"]
        cold = ["timeline", "--continuous-detection", "--multi-face", "--scene-camera", "vertical"]
        for flags in (cold, ["--await-layout"]):
            argv = ["worker", "48", "64", "/base", *common, *flags]
            source = io.BytesIO(struct.pack("<HHB", 48, 64, 0x8d))
            with self.subTest(flags=flags), patch.object(sys, "argv", argv), \
                    patch.object(sys, "stdin", buffer=source), patch.object(sys, "stdout", buffer=io.BytesIO()), \
                    patch.dict(sys.modules, body_video_face_sequence=Mock()), patch("effect_face_worker.serve") as output, \
                    patch("effect_face_worker.managed_face_root", return_value=Path("/models")), \
                    patch("effect_face_worker.capture_models", return_value=(None, {})), \
                    patch("effect_face_worker.prepare_camera"), patch("effect_face_worker.reader") as build, \
                    patch("effect_face_worker.capture_camera", return_value="camera") as camera:
                main()
                self.assertEqual(camera.call_args.kwargs["scene"], "vertical")
                settings = build.call_args.kwargs
                self.assertTrue(all(settings[k] for k in ("multi_face", "timeline", "continuous_detection")))
                self.assertFalse(any(settings[k] for k in ("lumi", "panel", "base_alignment", "portrait")))
                self.assertEqual(output.call_args.kwargs["camera"], "camera")

        for skip in ("--continuous-detection", "--multi-face", "timeline", "--managed-frames", "--face-camera"):
            invalid = [key for key in common + cold if key != skip]
            with self.subTest(skip=skip), patch.object(sys, "argv", ["worker", "48", "64", "/base", *invalid]), \
                    patch("effect_face_worker.managed_face_root", return_value=Path("/models")), \
                    self.assertRaisesRegex(ValueError, "timeline camera"):
                main()
        for flags in (0x4d, 0xcd, 0x85, 0x89, 0xad, 0x9d):
            with self.subTest(flags=flags), self.assertRaisesRegex(ValueError, "capture flags"):
                read_layout(source=io.BytesIO(struct.pack("<HHB", 48, 64, flags)))

    def test_only_the_panel_mode_transports_five_slots(self):
        import numpy as np
        face = dict(faces=np.zeros((1, 106, 2)), metadata=dict(yaw=[1], pitch=[2]), rolls=[3])
        faces = [dict(face, identifier=i) for i in range(6)]

        def run(*, subjects, panel=True, camera=None):
            sink = io.BytesIO()
            source = io.BytesIO((b"F" + bytes(4)) * 2)
            serve(source=source, sink=sink, width=1, height=1, managed=True, panel=panel,
                  lumi=True, multi_face=True, detect=Mock(side_effect=[subjects, None]), camera=camera)
            return sink.getvalue()

        for camera, stride in ((None, 864), (Mock(return_value=[0] * 12), 912)):
            data = run(subjects=faces[:5], camera=camera)
            self.assertEqual(len(data), 10 * stride)
            self.assertEqual(data[5*stride:], bytes(5*stride))
            for i in range(5):
                self.assertEqual(struct.unpack_from("<f", data, i * stride)[0], 1.)
        self.assertEqual(len(run(subjects=faces[:2], panel=False)), 4 * 864)
        for subjects in (faces, [faces[1], faces[1]]):
            with self.assertRaisesRegex(ValueError, "invalid effect face slots"):
                run(subjects=subjects)
        with self.assertRaisesRegex(ValueError, "invalid effect face slots"):
            run(subjects=faces[:3], panel=False)

    def test_landmark_only_single_face_and_compact_layouts_are_rejected(self):
        for missing in self.options:
            with self.subTest(missing=missing), self.assertRaisesRegex(ValueError, "untagged timeline"):
                self.capture(options=[flag for flag in self.options if flag != missing])
        for layout in (27, 3, 9, 10):
            with self.subTest(layout=layout), self.assertRaisesRegex(ValueError, "untagged timeline"):
                self.capture(layout=layout)


if __name__ == "__main__":
    unittest.main()
