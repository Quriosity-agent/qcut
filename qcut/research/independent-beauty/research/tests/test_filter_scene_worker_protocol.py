import io
import os
import struct
import sys
import unittest
import weakref
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from filter_portrait_head import PortraitHead
from filter_scene_worker import HEADER, SceneSegmenter, serve
from filter_skin_worker import input_frames


RESET = HEADER.pack(0, 0)
FRAME = HEADER.pack(2, 1) + bytes(8)


class SceneProtocolTests(unittest.TestCase):
    def test_zero_header_is_reserved_only_in_the_opted_in_scene_worker(self):
        for value in ("", "0", "true", "2"):
            with self.subTest(value=value), patch.dict(os.environ, QCUT_EFFECT_MASK_PROTOCOL=value):
                segmenter = Mock()
                segmenter.frame.return_value = np.array([[31]], np.uint8)
                writer = io.BytesIO()
                with self.assertRaisesRegex(ValueError, "dimensions"):
                    serve(reader=io.BytesIO(FRAME + RESET), writer=writer, segmenter=segmenter)
                self.assertEqual(writer.getvalue(), HEADER.pack(1, 1) + bytes([31]))
                segmenter.reset.assert_not_called()
        with patch.dict(os.environ, QCUT_EFFECT_MASK_PROTOCOL="1"), self.assertRaisesRegex(ValueError, "dimensions"):
            list(input_frames(reader=io.BytesIO(RESET)))

    @patch.dict(os.environ, QCUT_EFFECT_MASK_PROTOCOL="1")
    def test_exact_wire_order_with_consecutive_resets_and_region_suffixes(self):
        writer = Mock()
        segmenter = Mock()
        segmenter.portrait.bounds = (0, 0, 1, 0)
        segmenter.frame.return_value = np.array([[7, 9]], np.uint8)
        packet = HEADER.pack(2, 1) + bytes([7, 9]) + struct.pack("<4H", 0, 0, 2, 1)
        serve(reader=io.BytesIO(FRAME + RESET * 2 + FRAME), writer=writer,
              segmenter=segmenter, include_region=True)
        self.assertEqual([item.args[0] for item in writer.write.call_args_list],
                         [b"QMASKRDY", packet, b"QMASKRST", b"QMASKRST", packet])
        self.assertEqual(writer.flush.call_count, 5)
        self.assertEqual(segmenter.frame.call_count, 2)
        self.assertEqual(segmenter.reset.call_count, 2)

    @patch.dict(os.environ, QCUT_EFFECT_MASK_PROTOCOL="1")
    def test_protocol_does_not_ack_truncated_or_invalid_inputs(self):
        for data in (bytes(7), HEADER.pack(1, 0), HEADER.pack(0, 2),
                     HEADER.pack(4096, 4096), HEADER.pack(2, 2) + RESET):
            with self.subTest(data=data):
                segmenter = Mock()
                sink = io.BytesIO()
                with self.assertRaises(ValueError):
                    serve(reader=io.BytesIO(data), writer=sink, segmenter=segmenter)
                self.assertEqual(sink.getvalue(), b"QMASKRDY")
                segmenter.frame.assert_not_called()
                segmenter.reset.assert_not_called()

    @patch.dict(os.environ, QCUT_EFFECT_MASK_PROTOCOL="1")
    def test_reset_failure_is_fatal_without_an_acknowledgement(self):
        segmenter = Mock()
        segmenter.reset.side_effect = RuntimeError("flow failed")
        sink = io.BytesIO()
        with self.assertRaisesRegex(RuntimeError, "flow failed"):
            serve(reader=io.BytesIO(RESET + FRAME), writer=sink, segmenter=segmenter)
        self.assertEqual(sink.getvalue(), b"QMASKRDY")
        segmenter.frame.assert_not_called()

    @patch.dict(os.environ, QCUT_EFFECT_MASK_PROTOCOL="1")
    def test_frame_buffers_are_released_before_park(self):
        refs = []

        class Segmenter:
            def frame(self, rgba):
                matte = rgba[:, :, 0]
                refs.extend([weakref.ref(rgba), weakref.ref(matte)])
                return matte

            def reset(self):
                self.released = [ref() is None for ref in refs]

        worker = Segmenter()
        serve(reader=io.BytesIO(FRAME + RESET), writer=io.BytesIO(), segmenter=worker)
        self.assertEqual(worker.released, [True, True])

    @patch.dict(os.environ, QCUT_EFFECT_MASK_PROTOCOL="1")
    def test_reset_restores_acquisition_threshold_before_the_next_clip(self):
        def prediction(score):
            logits = np.zeros((1, 2, 224, 128), np.float32)
            logits[0, 1] = 100
            features = np.zeros((1, 128, 28, 16), np.float32)
            features[0, 0] = np.log(score / (1 - score)) * 64
            return logits, features

        parameters = np.zeros(258, np.float32)
        parameters[128] = 1
        head = PortraitHead(parameters=parameters)
        with patch("filter_scene_worker.load_session") as load, \
                patch("filter_scene_worker.load_head", return_value=head) as read_head:
            load.return_value.run.side_effect = [prediction(.96), prediction(.90)]
            worker = SceneSegmenter(kind="portrait-region", path="pack", short=128)
            data = HEADER.pack(128, 224) + bytes(128 * 224 * 4)
            sink = io.BytesIO()
            serve(reader=io.BytesIO(data + RESET + data), writer=sink,
                  segmenter=worker, include_region=True)
            load.assert_called_once()
            read_head.assert_called_once()
            acquired, rejected = sink.getvalue()[8:].split(b"QMASKRST")
            self.assertGreater(max(acquired[8:-8]), 0)
            self.assertEqual(rejected, HEADER.pack(128, 224) + bytes(128 * 224 + 8))
            self.assertEqual(worker.portrait.index, 1)
            self.assertFalse(head.active)

    def test_reset_discards_each_temporal_sequence_but_keeps_the_session(self):
        for kind, short in (("portrait-effect", 360), ("portrait-effect-region", 360),
                            ("portrait-binary", 128), ("portrait-region", 128),
                            ("portrait-relight", 128), ("portrait-v16", 128),
                            ("portrait", 128), ("portrait", 192), ("portrait", 360),
                            ("portrait-video", 360)):
            with self.subTest(kind=kind, short=short), patch("filter_scene_worker.load_session") as load, \
                    patch("filter_scene_worker.load_head", return_value=None):
                worker = SceneSegmenter(kind=kind, path="pack", short=short)
                old = worker.portrait
                if kind != "portrait-video":
                    old.gray = old.probability = old.binary = np.zeros((128, 128), np.uint8)
                    old.bounds = (1, 2, 10, 12)
                    old.index = 13
                worker.reset()
                new = worker.portrait
                self.assertIsNot(new, old)
                self.assertIs(new.session, load.return_value)
                load.assert_called_once()
                if kind == "portrait-video":
                    continue
                self.assertEqual(new.index, 0)
                self.assertEqual(new.refresh_period, old.refresh_period)
                self.assertEqual(new.single_pass, old.single_pass)
                self.assertEqual(new.short, short)
                self.assertEqual((new.bounds, new.binary, new.gray, new.probability), (None,) * 4)
                if kind == "portrait-v16":
                    self.assertIsNone(new.flow)
                else:
                    self.assertIsNotNone(new.flow)
                    self.assertIsNot(new.flow, old.flow)


if __name__ == "__main__":
    unittest.main()
