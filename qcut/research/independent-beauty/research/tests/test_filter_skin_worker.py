import hashlib
import os
from tempfile import TemporaryDirectory
from io import BytesIO
import json
from pathlib import Path
import struct
import sys
import unittest
from unittest.mock import Mock, patch

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import filter_skin_worker as worker
from algorithm_frame import resize_rgba
from filter_skin_sampling import axis, blit_rgba
import skin_mask_frontend as frontend


def wire_frame(*, pixels):
    height, width = pixels.shape[:2]
    return struct.pack("<II", width, height) + pixels.tobytes()


class FilterSkinInputTests(unittest.TestCase):
    def test_dimension_limits_apply_before_sampling(self):
        for width, height in ((1, 1), (4096, 1), (1920, 1080), (1080, 1920)):
            worker.validate_size(width=width, height=height)
        for width, height in ((0, 7), (1, -1), (4097, 1), (1, 4097), (1920, 1081),
                              (True, 1), (1, False), (128.0, 128)):
            with self.subTest(size=(width, height)), self.assertRaisesRegex(ValueError, "dimensions"):
                worker.validate_size(width=width, height=height)
        with self.assertRaisesRegex(ValueError, "unknown filter blit"):
            worker.blit_size(width=128, height=224, short=256)

    def test_blit_preserves_minimum_edges_without_upscaling(self):
        for width, height, short, expected in (
                (1920, 1080, 128, (227, 128)), (1080, 1920, 360, (360, 640)),
                (721, 961, 128, (168, 224)), (1024, 1024, 360, (640, 640)),
                (128, 4096, 128, (128, 4096)), (223, 222, 128, (223, 222)),
                (360, 641, 360, (360, 641)), (1, 1, 360, (1, 1))):
            with self.subTest(size=(width, height), short=short):
                self.assertEqual(worker.blit_size(width=width, height=height, short=short), expected)

    def test_swing_sampling_is_top_down_two_stage_q11(self):
        for width, height, short, size in ((854, 480, 128, (398, 224)),
                                           (480, 854, 128, (224, 398)),
                                           (854, 480, 360, (640, 360))):
            with self.subTest(width=width, height=height, short=short):
                pixels = np.random.default_rng(74).integers(0, 256, (height, width, 4), dtype=np.uint8)
                self.assertEqual(worker.blit_size(width=width, height=height, short=short, swing=True), size)
                resized = resize_rgba(frame=pixels, size=size)
                mask = (224, 128) if width > height else (128, 224)
                expected = resize_rgba(frame=resized, size=mask)[:, :, 2::-1].astype(np.int16) - 128
                tensor = worker.filter_tensor(rgba=pixels, short=short, swing=True)
                np.testing.assert_array_equal(tensor[0], expected)

    def test_swing_wire_restores_bottom_up_mask_and_rejects_wrong_backend(self):
        pixels = np.zeros((128, 128, 4), dtype=np.uint8)
        alpha = np.arange(128, dtype=np.uint8)[:, None].repeat(128, axis=1)
        sequence = Mock(backend="coreml")
        sequence.process.return_value = alpha
        with patch.object(worker, "native_images", return_value={"loaded_images": [], "private_native_images": []}):
            mask = worker.render(rgba=pixels, short=128, runtime=Path("."), sequence=sequence, swing=True)
        np.testing.assert_array_equal(mask, alpha[::-1])
        for backend in ("v50", "cpu"):
            with self.assertRaisesRegex(ValueError, "Swing sampling requires Core ML"):
                worker.serve(reader=BytesIO(), writer=BytesIO(), short=360, runtime=Path("."),
                             backend=backend, swing=True)

    def test_filter_profiles_cover_both_orientations_without_expanding_beauty(self):
        shapes = {(128, n) for n in range(128, 257, 16)} | {(n, 128) for n in range(128, 257, 16)}
        self.assertEqual(set(worker.FILTER_MODELS), shapes)
        self.assertNotIn((256, 128), frontend.MODELS)
        self.assertEqual(len(set(worker.FILTER_MODELS.values())), len(shapes))
        for width, height in shapes:
            with self.subTest(size=(width, height)):
                pixels = np.zeros((height, width, 4), np.uint8)
                self.assertEqual(worker.filter_tensor(rgba=pixels, short=360).shape, (1, height, width, 3))

    def test_color_is_signed_bottom_up_bgr_without_alpha(self):
        rgba = np.zeros((128, 128, 4), np.uint8)
        rgba[0] = [255, 127, 17, 0]
        rgba[-1] = [0, 128, 255, 23]
        original = rgba.copy()
        tensor = worker.filter_tensor(rgba=rgba, short=128)
        self.assertEqual(tensor.dtype, np.int16)
        np.testing.assert_array_equal(tensor[0, 0, 0], [127, 0, -128])
        np.testing.assert_array_equal(tensor[0, -1, 0], [-111, -1, 127])
        np.testing.assert_array_equal(rgba, original)

    def test_uv_lattice_half_weight_rounds_to_even(self):
        lower, upper, weight = axis(source=320, target=227)
        self.assertEqual((lower[134], upper[134], weight[134]), (189, 190, 26))
        with self.assertRaisesRegex(ValueError, "upscale"):
            blit_rgba(frame=np.zeros((2, 2, 4), np.uint8), size=(3, 2))

    def test_blit_keeps_twelve_bits_until_normalization(self):
        frame = np.zeros((2, 2, 4), np.uint8)
        frame[0, 0] = [6, 10, 14, 254]
        pixels = blit_rgba(frame=frame, size=(1, 1))
        expected = np.rint((frame[0, 0].astype(np.float32) / 1020).astype(np.float64) * 255)
        np.testing.assert_array_equal(pixels[0, 0], expected)

    def test_texture_then_staged_q11_sampling(self):
        rng = np.random.default_rng(314)
        for width, height, short, blit, mask in (
                (961, 721, 128, (224, 168), (176, 128)),
                (721, 961, 360, (480, 640), (128, 176)),
                (1025, 131, 128, (1001, 128), (256, 128))):
            with self.subTest(size=(width, height), short=short):
                rgba = rng.integers(0, 256, (height, width, 4), dtype=np.uint8)
                first = blit_rgba(frame=np.flipud(rgba), size=blit)
                expected = resize_rgba(frame=first, size=mask)
                direct = cv2.resize(np.flipud(rgba), mask, interpolation=cv2.INTER_LINEAR)
                self.assertFalse(np.array_equal(expected, direct))
                actual = worker.filter_tensor(rgba=rgba, short=short)
                np.testing.assert_array_equal(actual[0], expected[..., [2, 1, 0]].astype(np.int16) - 128)


class FilterSkinWorkerTests(unittest.TestCase):
    def test_supplemental_models_require_exact_bytes_and_cannot_replace_beauty(self):
        with TemporaryDirectory() as folder, patch.dict(os.environ, {"QCUT_FILTER_V51_SHAPES": folder}):
            path = Path(folder) / "skin-mask-integer-192x128.onnx"
            args = dict(runtime=folder, width=192, height=128)
            with self.assertRaisesRegex(ValueError, "Local Models"):
                worker.session_for(**args)
            data = bytes(worker.V51_EXTRA_BYTES)
            path.write_bytes(data)
            with self.assertRaisesRegex(ValueError, "identity mismatch"):
                worker.session_for(**args)
            with patch.dict(worker.FILTER_MODELS, {(192, 128): hashlib.sha256(data).hexdigest()}), \
                    patch.object(worker, "skin_cpu_session", return_value=object()) as supplemental:
                self.assertIs(worker.session_for(**args), supplemental.return_value)
                supplemental.assert_called_once_with(data=data, shape=[1, 128, 192, 3])
            with patch.object(worker, "load_skin_session", return_value=("verified", None, None)) as loader:
                self.assertEqual(worker.session_for(runtime=folder, width=128, height=128), "verified")
                loader.assert_called_once()
            worker.session_for.cache_clear()

    def setUp(self):
        self.runtime = Path("synthetic-worker-runtime")
        self.addCleanup(cv2.setNumThreads, cv2.getNumThreads())
        worker.session_for.cache_clear()
        self.addCleanup(worker.session_for.cache_clear)
        self.images = self.enterContext(patch.object(worker, "native_images", return_value={
            "loaded_images": ["/usr/lib/libSystem.B.dylib"], "private_native_images": [],
        }))

    def serve(self, *, payload, writer):
        worker.serve(reader=BytesIO(payload), writer=writer, short=128, runtime=self.runtime)

    def test_missing_contract_or_model_fails_before_session_creation(self):
        with patch.object(frontend, "cpu_session") as create, patch.object(Path, "read_text") as contract:
            contract.side_effect = FileNotFoundError("missing contract")
            with self.assertRaisesRegex(FileNotFoundError, "missing contract"):
                worker.session_for(runtime=self.runtime, width=128, height=128)
            contract.side_effect = None
            contract.return_value = "{}"
            with patch.object(Path, "read_bytes", side_effect=FileNotFoundError("missing model")), \
                    self.assertRaisesRegex(FileNotFoundError, "missing model"):
                worker.session_for(runtime=self.runtime, width=128, height=128)
            create.assert_not_called()

    def test_model_and_contract_cannot_override_pinned_profile(self):
        data = b"synthetic"
        digest = hashlib.sha256(data).hexdigest()
        contract = {"artifact_sha256": digest, "input_shape": [1, 128, 144, 3],
                    "input_type": "int64", "output_name": "prob"}
        for pinned, fields in (("0" * 64, {}), (digest, {"input_shape": [1, 144, 128, 3]}),
                               (digest, {"input_type": "float32"}), (digest, {"output_name": "other"}),
                               (digest, {"artifact_sha256": "0" * 64})):
            with self.subTest(fields=fields), patch.object(Path, "read_bytes", return_value=data), \
                    patch.object(Path, "read_text", return_value=json.dumps(contract | fields)), \
                    patch.dict(worker.FILTER_MODELS, {(144, 128): pinned}), \
                    patch.object(frontend, "cpu_session") as create:
                with self.assertRaisesRegex(ValueError, "model identity"):
                    worker.session_for(runtime=self.runtime, width=144, height=128)
                create.assert_not_called()

    def test_multiple_frames_have_distinct_headers_and_bottom_up_alpha(self):
        first = np.zeros((128, 144, 4), np.uint8)
        first[0, :, 2] = 255
        second = np.zeros((144, 128, 4), np.uint8)
        second[-1, :, 2] = 128

        def run(outputs, inputs):
            self.assertEqual(outputs, ["prob"])
            self.assertEqual(inputs["data"].dtype, np.int64)
            return [(inputs["data"][..., :1] + 128).astype(np.float32) / 256]

        session = Mock()
        session.run.side_effect = run
        writer = BytesIO()
        with patch.object(worker, "load_skin_session", return_value=(session, None, None)) as load, \
                patch.object(writer, "flush", wraps=writer.flush) as flush:
            self.serve(payload=b"".join(wire_frame(pixels=p) for p in (first, second, first)), writer=writer)
            self.assertEqual(flush.call_count, 3)
            self.assertEqual(load.call_count, 2)
            for width, height in ((144, 128), (128, 144)):
                load.assert_any_call(runtime=self.runtime, width=width, height=height,
                                     expected_hash=worker.FILTER_MODELS[width, height])
        a = struct.pack("<II", 144, 128) + bytes(127 * 144) + bytes([254]) * 144
        b = struct.pack("<II", 128, 144) + bytes([127]) * 128 + bytes(143 * 128)
        self.assertEqual(writer.getvalue(), a + b + a)
        self.assertEqual(self.images.call_count, 3)

    def test_camera_loading_signal_precedes_only_the_first_motion_load(self):
        still = np.zeros((128, 128, 4), np.uint8)
        motion = np.full_like(still, 65)
        payload = b"".join(wire_frame(pixels=p) for p in (still, still, motion, motion))
        mask = np.full((128, 128), 29, np.uint8)
        result = struct.pack("<II", 128, 128) + mask.tobytes()
        for backend in ("cpu", "coreml"):
            for managed in (False, True):
                writer = BytesIO()
                prelude = b"QMASKRDY" if managed else b""
                loading = b"QSKINFLT" if managed else b""

                def load(**options):
                    self.assertEqual(options["backend"], backend)
                    self.assertEqual(writer.getvalue(), prelude + result * 2 + loading)
                    return object()

                with self.subTest(backend=backend, managed=managed), \
                        patch.dict(os.environ, QCUT_EFFECT_MASK_PROTOCOL="1" if managed else "0"), \
                        patch("filter_skin_sequence.filter_flow", return_value=np.zeros((128, 128, 2), np.float32)), \
                        patch("filter_skin_sequence.float_session", side_effect=load) as session, \
                        patch.object(worker, "session_for", return_value=object()), \
                        patch.object(worker, "infer_skin_texture", return_value=np.repeat(mask[..., None], 4, axis=2)), \
                        patch.object(writer, "flush", wraps=writer.flush) as flush:
                    worker.serve(reader=BytesIO(payload), writer=writer, short=360, runtime=self.runtime,
                                 backend=backend, swing=backend == "coreml")
                    session.assert_called_once()
                    self.assertEqual(flush.call_count, 6 if managed else 4)
                    self.assertEqual(writer.getvalue(), prelude + result * 2 + loading + result * 2)

    def test_managed_skin_cannot_reset_or_accept_an_incompatible_backend(self):
        with patch.dict(os.environ, QCUT_EFFECT_MASK_PROTOCOL="1"):
            for options in ({"short": 128}, {"short": 360, "backend": "v50"},
                            {"short": 360, "backend": "coreml", "swing": True, "warm_swing": True}):
                writer = BytesIO()
                with self.subTest(**options), self.assertRaisesRegex(ValueError, "camera skin"):
                    worker.serve(reader=BytesIO(), writer=writer, runtime=self.runtime, **options)
                self.assertEqual(writer.getvalue(), b"")
            writer = BytesIO()
            with self.assertRaisesRegex(ValueError, "dimensions"):
                worker.serve(reader=BytesIO(bytes(8)), writer=writer, short=360, runtime=self.runtime)
            self.assertEqual(writer.getvalue(), b"QMASKRDY")

    def test_malformed_streams_never_reach_inference(self):
        with patch.object(worker, "render") as render:
            self.serve(payload=b"", writer=BytesIO())
            for payload, reason in ((bytes(7), "truncated filter header"),
                                    (struct.pack("<II", 1, 1) + bytes(3), "truncated filter RGBA"),
                                    (struct.pack("<II", 0xffffffff, 1), "dimensions")):
                writer = BytesIO()
                with self.subTest(reason=reason), self.assertRaisesRegex(ValueError, reason):
                    self.serve(payload=payload, writer=writer)
                self.assertEqual(writer.getvalue(), b"")
            render.assert_not_called()

    def test_rejects_unverified_opencv_before_processing(self):
        with patch.object(cv2, "__version__", "0.0.0"), self.assertRaisesRegex(ValueError, "OpenCV"):
            self.serve(payload=b"", writer=BytesIO())

    def test_invalid_network_outputs_cannot_escape_into_stream(self):
        payload = wire_frame(pixels=np.zeros((1, 1, 4), np.uint8))
        session = Mock()
        for output, reason in ((np.zeros((1, 128, 128), np.float32), "shape mismatch"),
                               (np.full((1, 128, 128, 1), np.nan, np.float32), "finite skin probabilities")):
            session.run.return_value = [output]
            writer = BytesIO()
            with self.subTest(reason=reason), patch.object(worker, "session_for", return_value=session), \
                    self.assertRaisesRegex(ValueError, reason):
                self.serve(payload=payload, writer=writer)
            self.assertEqual(writer.getvalue(), b"")

    def test_private_library_aborts_before_writing_mask(self):
        payload = wire_frame(pixels=np.zeros((1, 1, 4), np.uint8))
        session = Mock()
        session.run.return_value = [np.zeros((1, 128, 128, 1), np.float32)]
        for path, flagged in (("/tmp/libcccreator.dylib", True), ("/tmp/libAGFX.dylib", False),
                              ("/PrivateRuntimes/JianyingFilter/current/lib.dylib", False),
                              ("/Applications/VideoFusion-macOS.app/Contents/Frameworks/lib.dylib", False)):
            self.images.return_value = {"loaded_images": [path], "private_native_images": [path] if flagged else []}
            writer = BytesIO()
            with self.subTest(path=path), patch.object(worker, "session_for", return_value=session), \
                    self.assertRaisesRegex(RuntimeError, "private runtime"):
                self.serve(payload=payload, writer=writer)
            self.assertEqual(writer.getvalue(), b"")


if __name__ == "__main__":
    unittest.main()
