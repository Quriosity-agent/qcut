import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import effect_focus as focus
from effect_face_worker import serve


def synthetic_heads():
    heads = [np.zeros((1, 320 // stride, 256 // stride, channels), np.float32)
             for stride, channels in zip(focus.STRIDES * 2, (8, 8, 8, 12, 4, 4, 4, 6), strict=True)]
    for cls in heads[4:]:
        cls[..., 1::2] = 20
    return heads


class FocusDetectorTest(unittest.TestCase):
    def test_network_alignment(self):
        for size, target in [((480, 640), (256, 320)), ((1080, 1920), (256, 448)),
                             ((640, 360), (448, 256)), ((256, 288), (256, 256)),
                             ((256, 289), (256, 320))]:
            self.assertEqual(focus.network_size(size=size), target)
        for invalid in [(16, 2048), (1, 800), (4097, 4097)]:
            with self.assertRaises(ValueError):
                focus.network_size(size=invalid)

    def test_all_four_scales_and_interleaved_classes(self):
        for i, stride in enumerate(focus.STRIDES):
            heads = synthetic_heads()
            j = 128 // stride
            heads[i + 4][0, j, j, -2:] = [50, 0]
            rects, confidence = focus.decode(heads=heads, size=(256, 320), scales=(1., 1.))
            self.assertEqual(rects.shape, (1, 4))
            self.assertGreater(confidence[0], .95)
            w, h = np.array(focus.ANCHORS[i]) * (2 if i == 3 else 1.4142)
            expected = [int(128 - w / 2), int(128 - h / 2), int(128 + w / 2), int(128 + h / 2)]
            box = rects[0].copy()
            box[2:] += box[:2] - 1
            np.testing.assert_array_equal(box, expected)

    def test_detects_empty_and_rejects_wrong_stride(self):
        heads = synthetic_heads()
        rects, _ = focus.decode(heads=heads, size=(256, 320), scales=(1., 1.))
        self.assertFalse(rects.size)
        heads[3] = heads[2]
        with self.assertRaisesRegex(ValueError, "feature map"):
            focus.decode(heads=heads, size=(256, 320), scales=(1., 1.))

    def test_wrong_digest_fails_before_inference(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(focus, "cpu_session") as build:
            path = Path(folder) / focus.MODEL_FILENAME
            path.write_bytes(bytes(224774))
            with self.assertRaisesRegex(ValueError, "identity"):
                focus.FocusDetector(model=path)
            build.assert_not_called()

    def test_warm_rejection_stops_refinement(self):
        heads = {k: object() for k in (120, 160)}
        engine = Mock()
        policy = Mock()
        policy.validate.side_effect = [None, focus.RejectedVideoFace("obscured")]
        with patch.object(focus, "start_video_face", return_value=(engine, {"heads": heads}, {}, (32, 32))):
            with self.assertRaises(focus.RejectedVideoFace):
                focus.refine(rgba=None, box=None, root=None, assets=None, models={}, policy=policy)
        self.assertEqual([item.kwargs["size"] for item in policy.validate.call_args_list], [120, 120])
        engine.process.assert_not_called()

    def test_clips_only_box_before_integer_rounding_and_suppresses_extreme_yaw(self):
        points = np.linspace([-34.5, 30], [29.75, 85], 106, dtype=np.float32)
        raw = points.copy()
        head = dict(fc_yaw=np.array([45.]), fc_pitch=np.array([0.]), prob=np.array([.01, .99, 0]))
        box, roll = focus.subject(result={"tracked": points, "heads": {120: head}}, size=(360, 640))
        self.assertEqual(roll, 0)
        np.testing.assert_array_equal(box, np.array([0, 555 / 640, 29 / 360, 55 / 640], np.float32))
        np.testing.assert_array_equal(points, raw)

    def test_unchanged_input_is_cached_and_reset_clears_it(self):
        reader = focus.FocusReader.__new__(focus.FocusReader)
        reader.reset()
        reader.detector = Mock()
        reader.detector.detect.return_value = {"rects": []}
        reader.size = (32, 32)
        frame = bytes(32 * 32 * 4)
        stream = io.BytesIO(b"F" + frame + b"S" + frame + b"R" + b"F" + frame)
        sink = io.BytesIO()
        serve(source=stream, sink=sink, width=32, height=32, managed=True, lumi=True,
              detect=reader, encode=focus.focus_packet)
        self.assertEqual(reader.detector.detect.call_count, 2)
        self.assertEqual(sink.getvalue(), bytes(200) + b"R" + bytes(100))

    def test_bounded_finite_focus_packets(self):
        item = ([.2, .3, .4, .25], .5)
        data = focus.focus_packet([item])
        self.assertEqual(len(data), 100)
        self.assertEqual(data[20:], bytes(80))
        self.assertEqual(np.frombuffer(data, "<f4")[4], .5)
        with self.assertRaises(ValueError):
            focus.focus_packet([item] * 6)
        with self.assertRaises(ValueError):
            focus.focus_packet([(item[0], float("nan"))])


if __name__ == "__main__":
    unittest.main()
