import io
import struct
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from filter_portrait import (PortraitSequence, classify, crop_region, foreground_probability, infer,
                             prepare, refine, resize_roi, restore_roi)
from skin_mask_sequence import gray_from_bgr
from filter_scene_worker import HEADER, SceneSegmenter, load_session, serve, sky_mask


class PortraitTests(unittest.TestCase):
    def test_periodic_refresh_counts_model_calls_instead_of_output_frames(self):
        rgba = np.zeros((128, 128, 4), np.uint8)
        empty = np.zeros((128, 128), np.float32)
        for short, single, expected in [(128, False, [14, 28]), (360, True, [14, 28]),
                                        (192, False, [7, 14, 21, 28]),
                                        (360, False, [7, 14, 21, 28])]:
            with self.subTest(short=short, single=single), \
                    patch("filter_portrait.infer", return_value=empty), \
                    patch("filter_portrait.smooth", return_value=empty) as smooth:
                sequence = PortraitSequence(session=None, short=short, single_pass=single)
                for _ in range(29):
                    sequence.frame(rgba=rgba)
                self.assertEqual(smooth.call_count, 28)
                refreshed = [i for i, call in enumerate(smooth.call_args_list, 1)
                             if call.kwargs["force_refresh"]]
                self.assertEqual(refreshed, expected)

    def test_blit_profiles_keep_the_same_network_shape(self):
        frame = np.zeros((480, 854, 4), dtype=np.uint8)
        frame[:, :, 2] = 200
        frame[:, 432:440, 0] = 255
        first = prepare(rgba=frame, short=360)
        other = prepare(rgba=frame, short=192)
        np.testing.assert_array_equal(prepare(rgba=frame, short=128), other)
        self.assertEqual(prepare(rgba=np.zeros((640, 480, 4), np.uint8), short=128).shape, (176, 128, 3))
        self.assertEqual(first.shape, (128, 224, 3))
        self.assertEqual(first.shape, other.shape)
        self.assertTrue(np.all(first[..., 0] == 200))
        self.assertFalse(np.array_equal(first, other))
        self.assertEqual(prepare(rgba=frame.transpose(1, 0, 2), short=192).shape, (224, 128, 3))

    def test_elongated_effect_mattes_preserve_aspect_with_bounded_storage(self):
        for long, expected in [(282, 304), (360, 384), (480, 512), (540, 576),
                               (780, 832), (1200, 1280), (3600, 3840), (4050, 4096)]:
            for vertical in (True, False):
                shape = (long, 120) if vertical else (120, long)
                frame = np.zeros((*shape, 4), dtype=np.uint8)
                for short in (128, 360):
                    with self.subTest(shape=shape, short=short):
                        bgr = prepare(rgba=frame, short=short, portrait_effect=True)
                        target = (expected, 128) if vertical else (128, expected)
                        self.assertEqual(bgr.shape, (*target, 3))
                        self.assertEqual(gray_from_bgr(bgr=bgr, portrait_effect=True).shape, target)
                        with self.assertRaises(ValueError):
                            gray_from_bgr(bgr=bgr)
                for short in (192, 360):
                    classic = prepare(rgba=frame, short=short)
                    self.assertEqual(max(classic.shape[:2]), 256)
                    self.assertEqual(gray_from_bgr(bgr=classic).shape, classic.shape[:2])

    def test_effect_gray_rejects_oversized_unaligned_or_wrong_short_edges(self):
        for shape in [(128, 4112), (305, 128), (127, 304), (192, 1280), (64, 128), (130, 128)]:
            with self.subTest(shape=shape), self.assertRaises(ValueError):
                gray_from_bgr(bgr=np.zeros((*shape, 3), np.uint8), portrait_effect=True)

    def test_effect_classifies_once_and_filter_keeps_both_passes(self):
        probability = np.ones((64, 64), np.float32)
        probability[26:38, 26:38] = .4
        with patch("filter_portrait.classify", wraps=classify) as classify_calls:
            refine(probability=probability, previous=None, single_pass=True)
            self.assertEqual(classify_calls.call_count, 1)
            classify_calls.reset_mock()
            refine(probability=probability, previous=None)
            self.assertEqual(classify_calls.call_count, 2)

    def test_bounds_expand_with_aspect_and_large_regions_use_the_frame(self):
        def crop(bounds):
            return crop_region(bounds=bounds, width=224, height=128)
        self.assertEqual(crop(None), (0, 0, 224, 128))
        self.assertEqual(crop((45, 36, 133, 91)), (31, 19, 190, 109))
        self.assertEqual(crop((0, 0, 223, 127)), crop(None))
        self.assertEqual(crop((0, 0, 30, 10)), (0, 0, 36, 20))

    def test_padding_rounds_once_at_the_previous_contour_boundary(self):
        for bounds, expected in [
            ((21, 17, 79, 160), (13, 0, 109, 192)),
            ((0, 13, 81, 110), (0, 1, 97, 169)),
            ((23, 12, 70, 138), (16, 0, 94, 165)),
        ]:
            with self.subTest(bounds=bounds):
                self.assertEqual(crop_region(bounds=bounds, width=128, height=224), expected)
                x, y, w, h = bounds
                left, top, cw, ch = expected
                self.assertEqual(crop_region(bounds=(y, x, h, w), width=224, height=128),
                                 (top, left, ch, cw))

    def test_roi_rounds_each_axis_before_the_next(self):
        data = np.repeat(np.array([[0, 1], [1, 2]], np.uint8)[..., None], 3, axis=2)
        rgb = resize_roi(bgr=data, size=(3, 3))
        self.assertEqual(rgb[1, 1, 0], 0)
        probability = restore_roi(probabilities=data[..., 0].astype(np.float32) / 2, size=(3, 3))
        self.assertEqual(probability[1, 1], .5)

    def test_probabilities_keep_ties_and_logit_direction(self):
        logits = np.array([[[0, 0, 0]], [[-16, 0, 16]]], np.float32)
        p = foreground_probability(logits=logits)
        self.assertEqual(p.dtype, np.float32)
        self.assertEqual(p[0, 1], .5)
        self.assertLess(p[0, 0], .3)
        self.assertGreater(p[0, 2], .7)

    def test_roi_inference_zeroes_the_exterior_and_centers_bgr(self):
        session = Mock()
        session.run.return_value = [np.zeros((1, 2, 128, 224), np.float32)]
        bgr = np.full((128, 224, 3), 128, np.uint8)
        mask = infer(bgr=bgr, session=session, bounds=(45, 36, 133, 91))
        tensor = session.run.call_args.args[1]["data"]
        self.assertEqual(tensor.shape, (1, 3, 128, 224))
        self.assertFalse(tensor.any())
        self.assertEqual(np.count_nonzero(mask), 190 * 109)
        self.assertEqual(mask[19, 31], .5)

    def test_hysteresis_and_contour_areas(self):
        p = np.full((128, 128), .5, np.float32)
        self.assertFalse(classify(probability=p, previous=None).any())
        previous = np.full_like(p, 255, np.uint8)
        self.assertTrue(classify(probability=p, previous=previous).all())
        p.fill(0)
        p[10:90, 10:90] = .9
        p[20:23, 20:23] = 0
        p[50:70, 50:70] = 0
        p[100:110, 100:110] = .9
        binary, bounds, matte = refine(probability=p, previous=None)
        self.assertEqual(bounds, (10, 10, 79, 79))
        self.assertEqual(binary[21, 21], 255)
        self.assertEqual(binary[60, 60], 0)
        self.assertEqual(binary[105, 105], 0)
        self.assertEqual(matte[21, 21], 0)
        self.assertLess(matte[10, 10], matte[30, 30])


    def test_hysteresis_updates_twice_when_a_hole_grows(self):
        p = np.zeros((80, 80), np.float32)
        p[10:70, 10:70] = .9
        p[29:51, 29:51] = .45
        p[30:50, 30:50] = 0
        previous = np.full(p.shape, 255, np.uint8)
        first = classify(probability=p, previous=previous)
        second, bounds, _ = refine(probability=p, previous=previous)
        self.assertEqual(bounds, (10, 10, 59, 59))
        self.assertGreater(np.count_nonzero(first), np.count_nonzero(second))

    def test_gaussian_coverage_is_quantized_before_alpha(self):
        p = np.zeros((80, 80), np.float32)
        p[10:70, 10:70] = 1
        p[10, 10] = .78
        _, _, alpha = refine(probability=p, previous=None)
        self.assertEqual(alpha[10, 10], int(134 * .78))
        self.assertEqual(alpha[11, 11], 255)
        self.assertEqual(alpha[9, 10], 0)


class SceneWorkerTests(unittest.TestCase):
    def test_binary_portrait_publishes_the_current_contour_without_affecting_soft_masks(self):
        with patch('filter_scene_worker.load_session'), patch('filter_scene_worker.load_head'), \
                patch('filter_scene_worker.PortraitSequence') as make:
            hard = SceneSegmenter(kind="portrait-binary", path="pack", short=128)
            soft = SceneSegmenter(kind="portrait", path="pack", short=128)
            self.assertEqual(make.call_count, 2)
            model = make.return_value
            with self.assertRaises(ValueError):
                SceneSegmenter(kind="portrait-binary", path="pack", short=360)
            blank = np.zeros((128, 224), np.uint8)
            subject = blank.copy()
            subject[:, 40:130] = 255
            soft_edge = subject // 2
            model.frame.return_value = soft_edge
            model.binary = subject
            self.assertIs(hard.frame(None), subject)
            self.assertIs(soft.frame(None), soft_edge)
            model.binary = blank
            self.assertIs(hard.frame(None), blank)
            self.assertEqual(model.frame.call_count, 3)

    def test_effect_region_combines_single_pass_sampling_and_tracking(self):
        with patch("filter_scene_worker.load_session"), patch("filter_scene_worker.load_head") as head, \
                patch("filter_scene_worker.PortraitSequence") as make:
            worker = SceneSegmenter(kind="portrait-effect-region", path="pack", short=360)
            self.assertTrue(worker.region)
            self.assertFalse(worker.binary)
            self.assertTrue(make.call_args.kwargs["single_pass"])
            self.assertEqual(make.call_args.kwargs["short"], 360)
            self.assertIs(make.call_args.kwargs["head"], head.return_value)
            matte = np.full((128, 224), 97, np.uint8)
            make.return_value.frame.return_value = matte
            self.assertIs(worker.frame(None), matte)
            with self.assertRaises(ValueError):
                SceneSegmenter(kind="portrait-effect-region", path="pack", short=128)

    def test_v16_uses_its_own_logits_and_region_without_a_v15_head(self):
        with patch("filter_scene_worker.load_session") as load, patch("filter_scene_worker.load_head") as head:
            worker = SceneSegmenter(kind="portrait-v16", path="pack", short=128)
            load.assert_called_once_with(kind="portrait-v16", path="pack", with_features=False)
            head.assert_not_called()
            self.assertTrue(worker.region)
            self.assertFalse(worker.binary)
            self.assertTrue(worker.portrait.single_pass)
            self.assertIsNone(worker.portrait.flow)
            rgba = np.zeros((224, 128, 4), np.uint8)
            mask = np.zeros((224, 128), np.float32)
            mask[64:126, 21:74] = .9
            with patch("filter_portrait.infer", side_effect=[mask, mask * .5]) as predict:
                worker.frame(rgba)
                self.assertEqual(worker.portrait.bounds, (21, 64, 52, 61))
                worker.frame(rgba)
                self.assertIsNone(worker.portrait.bounds)
                self.assertEqual([call.kwargs["bounds"] for call in predict.call_args_list], [None, None])
            with self.assertRaises(ValueError):
                SceneSegmenter(kind="portrait-v16", path="pack", short=360)

    def test_relight_tracks_its_own_silhouette_without_an_external_head_or_region(self):
        with patch("filter_scene_worker.load_session") as load, patch("filter_scene_worker.load_head") as head:
            worker = SceneSegmenter(kind="portrait-relight", path="pack", short=128)
            load.assert_called_once_with(kind="portrait-relight", path="pack", with_features=False)
            head.assert_not_called()
            self.assertFalse(worker.region)
            self.assertFalse(worker.binary)
            self.assertTrue(worker.portrait.single_pass)
            self.assertEqual(worker.portrait.refresh_period, 14)
            self.assertIsNotNone(worker.portrait.flow)
            with self.assertRaises(ValueError):
                SceneSegmenter(kind="portrait-relight", path="pack", short=360)

    def test_v16_rejects_an_incomplete_or_wrong_model(self):
        with tempfile.TemporaryDirectory() as root, patch("filter_scene_worker.ort.InferenceSession") as session:
            for size in (0, 516927, 516928, 516929):
                with (Path(root) / "portrait-v16.onnx").open("wb") as f:
                    f.truncate(size)
                with self.assertRaises(ValueError):
                    load_session(kind="portrait-v16", path=root)
            session.assert_not_called()

    def test_soft_matte_region_uses_tracker_spans_not_the_visible_alpha(self):
        with patch("filter_scene_worker.load_session"), patch("filter_scene_worker.load_head"), \
                patch("filter_scene_worker.PortraitSequence") as make:
            worker = SceneSegmenter(kind="portrait-region", path="pack", short=128)
            self.assertTrue(worker.region)
            self.assertFalse(worker.binary)
            with self.assertRaises(ValueError):
                SceneSegmenter(kind="portrait-region", path="pack", short=360)
            matte = np.zeros((128, 224), np.uint8)
            matte[60, 70] = 128
            seq = make.return_value
            seq.frame.return_value = matte
            for bounds, edges in [
                    ((60, 40, 20, 30), (60, 40, 81, 71)),
                    ((0, 0, 223, 127), (0, 0, 224, 128)),
                    ((0, 0, 0, 0), (0, 0, 1, 1)),
                    (None, (0, 0, 0, 0))]:
                with self.subTest(bounds=bounds):
                    seq.bounds = bounds
                    writer = io.BytesIO()
                    serve(reader=io.BytesIO(HEADER.pack(1, 1) + bytes(4)),
                          writer=writer, segmenter=worker, include_region=worker.region)
                    self.assertEqual(writer.getvalue(), HEADER.pack(224, 128) +
                                     matte.tobytes() + struct.pack("<4H", *edges))
            self.assertEqual(seq.frame.call_count, 4)

    def test_missing_short_or_corrupt_model_never_reaches_ort(self):
        with tempfile.TemporaryDirectory() as root, patch("filter_scene_worker.ort.InferenceSession") as ort:
            model = Path(root) / "portrait-v15.onnx"
            for size in (0, 17, 830131):
                if size:
                    model.write_bytes(bytes(size))
                with self.assertRaises(ValueError):
                    load_session(kind="portrait", path=root)
            with self.assertRaises(ValueError):
                SceneSegmenter(kind="sky", path=root, short=360)
            ort.assert_not_called()

    def test_sky_rgb_normalization_and_mask_orientation(self):
        session = Mock()
        pixels = np.zeros((16, 24, 4), np.uint8)
        pixels[..., 0] = 255
        pred = np.full((1, 1, 320, 320), -.01, np.float32)
        pred[0, 0, 0] = 1.01
        session.run.return_value = [pred]
        mask = sky_mask(rgba=pixels, session=session)
        tensor = session.run.call_args.args[1]["input.1"]
        self.assertEqual(tensor.shape, (1, 3, 320, 320))
        self.assertAlmostEqual(float(tensor[0, 0, 0, 0]), .515 / .229, places=5)
        self.assertEqual(mask[0, 0], 255)
        self.assertEqual(mask[-1, 0], 0)
        pred[0, 0, 0] = np.nan
        with self.assertRaises(ValueError):
            sky_mask(rgba=pixels, session=session)

    def test_worker_limits_and_short_reads(self):
        segmenter = Mock()
        segmenter.frame.return_value = np.array([[8], [4]], np.uint8)
        for bad in (b"x", HEADER.pack(0, 1), HEADER.pack(4096, 4096), HEADER.pack(1, 1) + b"x"):
            with self.assertRaises(ValueError):
                serve(reader=io.BytesIO(bad), writer=io.BytesIO(), segmenter=segmenter)
        segmenter.frame.assert_not_called()
        writer = io.BytesIO()
        serve(reader=io.BytesIO((HEADER.pack(1, 1) + bytes(4)) * 2), writer=writer, segmenter=segmenter)
        self.assertEqual(writer.getvalue(), (HEADER.pack(1, 2) + bytes([8, 4])) * 2)


if __name__ == "__main__":
    unittest.main()
