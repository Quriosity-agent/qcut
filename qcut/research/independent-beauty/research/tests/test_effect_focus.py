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

    def test_both_alignment_sizes_use_the_verified_integer_windows(self):
        for size in (120, 160):
            with self.subTest(size=size), patch.object(focus.Stage1, "__init__", return_value=None) as build:
                path = Path(f"face-align-{size}.onnx")
                focus.FocusStage(size=size, model=path, policy=Mock())
                build.assert_called_once_with(size=size, model=path, probability_heads=True, fold_windows=True)

    def test_each_head_must_pass_the_120_table_before_landmark_decoding(self):
        for size in (160, 120):
            with self.subTest(size=size):
                stage = focus.FocusStage.__new__(focus.FocusStage)
                stage.size = size
                stage.policy = Mock()
                heads = {"visibility": object()}
                stage.policy.validate.side_effect = [None, focus.RejectedVideoFace("occluded")]
                with patch.object(focus.Stage1, "infer", return_value=heads):
                    self.assertIs(stage.infer(tensor=None), heads)
                    with self.assertRaises(focus.RejectedVideoFace):
                        stage.infer(tensor=None)
                self.assertEqual(stage.policy.validate.call_count, 2)
                stage.policy.validate.assert_called_with(heads=heads, size=120)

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

    def test_two_boxes_converging_on_one_face_keep_the_final_head_winner(self):
        def item(x, score, name):
            return (focus.BodyFaceSlot(active=True, box=np.array([x, 12, 30, 40], np.float32),
                                       confidence=np.float32(score)), name)

        candidates = [item(5, .97, "first"), item(6, .99, "refined"), item(180, .98, "other")]
        self.assertEqual(focus.select_subjects(candidates=candidates), ["refined", "other"])
        tied = [item(5, .95, "first"), item(6, .95, "second")]
        self.assertEqual(focus.select_subjects(candidates=tied), ["first"])

    def test_multiple_candidates_keep_detector_order_and_stop_at_fifth_valid_face(self):
        reader = focus.FocusReader.__new__(focus.FocusReader)
        reader.size = (32, 32)
        reader.reset()
        reader.detector = Mock()
        reader.detector.detect.return_value = {"rects": list(range(9))}
        reader._locate = Mock(side_effect=lambda frame, box: None if box in (1, 4) else (focus.BodyFaceSlot(active=True), box))
        out = reader(rgba=np.zeros((32, 32, 4), np.uint8))
        self.assertEqual(out, [0, 2, 3, 5, 6])
        self.assertCountEqual([item.kwargs["box"] for item in reader._locate.call_args_list], range(7))

    def test_failed_parallel_candidate_does_not_cache_a_partial_frame(self):
        reader = focus.FocusReader.__new__(focus.FocusReader)
        reader.size = (32, 32)
        reader.reset()
        reader.detector = Mock()
        reader.detector.detect.return_value = {"rects": [0, 1]}
        reader._locate = Mock(side_effect=ValueError("invalid head"))
        frame = np.zeros((32, 32, 4), np.uint8)
        with self.assertRaisesRegex(ValueError, "invalid head"):
            reader(rgba=frame)
        self.assertIsNone(reader.image)
        reader._locate = lambda frame, box: (focus.BodyFaceSlot(active=True), box)
        self.assertEqual(reader(rgba=frame), [0, 1])


    def test_managed_focus_frame_orientation(self):
        import effect_face_worker as worker

        for w, h, expected in [(1920, 1080, (640, 360)), (1080, 1920, (360, 640)),
                               (1280, 960, (640, 480)), (320, 180, (320, 180))]:
            with self.subTest(width=w, height=h):
                frame = bytes(expected[0] * expected[1] * 4)
                source = io.BytesIO(b"S" + frame + b"R")
                sink = io.BytesIO()
                argv = ["worker", str(w), str(h), "root", "--managed-frames",
                        "--focus-models", "models"]
                with patch.object(sys, "argv", argv), patch.object(focus, "FocusReader") as model, \
                        patch.object(sys, "stdin", Mock(buffer=source)), \
                        patch.object(sys, "stdout", Mock(buffer=sink)):
                    model.return_value.return_value = []
                    worker.main()
                self.assertEqual(model.call_args.kwargs["size"], expected)
                self.assertEqual(model.return_value.call_args.kwargs["rgba"].shape,
                                 (expected[1], expected[0], 4))
                model.return_value.reset.assert_called_once_with()
                self.assertEqual(sink.getvalue(), bytes(100) + b"R")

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
