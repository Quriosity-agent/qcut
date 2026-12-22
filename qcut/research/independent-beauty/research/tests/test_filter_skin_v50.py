"""Local-only v5.0 profile selection and wire protocol checks."""
import hashlib
import io
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import filter_skin_sequence as sequence
import filter_skin_worker as worker


class FilterV50Tests(unittest.TestCase):
    def setUp(self):
        self.runtime = TemporaryDirectory()
        self.addCleanup(self.runtime.cleanup)
        self.root = Path(self.runtime.name)
        self.addCleanup(worker.v50_session.cache_clear)
        self.path = self.root / "v50-224x128.onnx"

    def load(self):
        return worker.v50_session(runtime=self.root, width=224, height=128)

    def test_missing_unpinned_oversize_and_symlink_models_fail_before_inference(self):
        with patch.object(worker, "skin_cpu_session") as create:
            with self.assertRaisesRegex(ValueError, "local v5.0"):
                self.load()
            for size in [1, worker.V50_BYTES, worker.V50_BYTES + 1]:
                self.path.write_bytes(bytes(size))
                with self.assertRaisesRegex(ValueError, "identity"):
                    self.load()
            target = self.path.rename(self.root / "other")
            self.path.symlink_to(target)
            with self.assertRaisesRegex(ValueError, "local v5.0"):
                self.load()
            create.assert_not_called()

    def test_exact_verified_bytes_go_to_cpu_once_per_session(self):
        data = b"fixture"
        self.path.write_bytes(data)
        with patch.object(worker, "V50_BYTES", len(data)), \
                patch.dict(worker.V50_MODELS, {(224, 128): hashlib.sha256(data).hexdigest()}), \
                patch.object(worker, "skin_cpu_session") as create:
            self.assertIs(self.load(), self.load())
            create.assert_called_once_with(data=data, shape=[1, 128, 224, 3])

    def test_no_implicit_profile_switch(self):
        self.assertEqual(set(worker.V50_MODELS), {(224, 128), (128, 224)})
        self.assertTrue(set(worker.V50_MODELS.values()).isdisjoint(worker.FILTER_MODELS.values()))
        with self.assertRaisesRegex(ValueError, "dimensions"):
            worker.v50_session(runtime=self.root, width=128, height=128)
        with self.assertRaisesRegex(ValueError, "360"):
            worker.serve(reader=io.BytesIO(), writer=io.BytesIO(), short=128, runtime=self.root, backend="v50")
        for args in [dict(executor=Mock()), dict(ready=lambda: True)]:
            with self.assertRaisesRegex(ValueError, "no floating"):
                sequence.FilterSkinSequence(backend="v50", **args)

    def test_unsupported_frames_are_rejected_before_inference_and_reset_tracking(self):
        def packet(width, height):
            return worker.HEADER.pack(width, height) + bytes(width * height * 4)

        rejected = [(512, 512), (1536, 1024), (640, 480), (480, 640)]
        accepted = packet(224, 128)
        data = accepted + b"".join(packet(*size) for size in rejected) + accepted
        output = io.BytesIO()
        with patch.object(worker, "v50_session") as load, \
                patch.object(worker, "session_for", side_effect=AssertionError("unexpected v5.1")), \
                patch.object(worker, "infer_skin_texture", return_value=np.zeros((128, 224, 4), np.uint8)) as infer, \
                patch.object(worker, "native_images", return_value=dict(private_native_images=[], loaded_images=[])):
            worker.serve(reader=io.BytesIO(data), writer=output, short=360, runtime=self.root, backend="v50")
        self.assertEqual(load.call_count, 2)
        self.assertEqual(infer.call_count, 2)
        mask = worker.HEADER.pack(224, 128) + bytes(224 * 128)
        self.assertEqual(output.getvalue(), mask + worker.HEADER.pack(0, 0) * len(rejected) + mask)

    def test_serial_predictions_duplicates_and_rotation_stay_on_v50(self):
        def packet(width, height, value):
            return worker.HEADER.pack(width, height) + bytes([value]) * (width * height * 4)

        payload = 2 * packet(224, 128, 0) + packet(224, 128, 255) + packet(128, 224, 255)
        out = io.BytesIO()

        def output(*, session, tensor):
            return np.full((*tensor.shape[1:3], 4), 127, np.uint8)

        with patch.object(worker, "v50_session") as get, \
                patch.object(worker, "session_for", side_effect=AssertionError("unexpected v5.1")), \
                patch.object(sequence, "float_session", side_effect=AssertionError("unexpected float")), \
                patch.object(worker, "infer_skin_texture", side_effect=output), \
                patch.object(worker, "native_images", return_value=dict(private_native_images=[], loaded_images=[])):
            worker.serve(reader=io.BytesIO(payload), writer=out, short=360, runtime=self.root, backend="v50")
        self.assertEqual([(c.kwargs["width"], c.kwargs["height"]) for c in get.call_args_list],
                         [(224, 128), (224, 128), (128, 224)])
        self.assertEqual(out.getvalue(), b"".join(
            worker.HEADER.pack(w, h) + bytes([127]) * w * h
            for w, h in [(224, 128)] * 3 + [(128, 224)]))

    @unittest.skipUnless(os.environ.get("QCUT_FILTER_V50_ROOT"), "requires local profiles")
    def test_real_cpu_sessions(self):
        root = Path(os.environ["QCUT_FILTER_V50_ROOT"])
        for width, height in worker.V50_MODELS:
            session = worker.v50_session(runtime=root, width=width, height=height)
            tensor = np.zeros((1, height, width, 3), np.int16)
            result = worker.infer_skin_texture(session=session, tensor=tensor)
            self.assertEqual(result.shape, (height, width, 4))
            self.assertEqual(session.get_providers(), ["CPUExecutionProvider"])
