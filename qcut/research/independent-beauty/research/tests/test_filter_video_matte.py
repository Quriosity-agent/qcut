import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from algorithm_frame import resize_rgba
from filter_scene_worker import SceneSegmenter, load_session
from filter_skin_worker import blit_size
from filter_video_matte import VideoMatte, mask_size, matte_bytes


class VideoMatteTests(unittest.TestCase):
    def test_padded_network_grid_preserves_orientation(self):
        for width, height, long in ((90, 160, 512), (480, 640, 384), (800, 1104, 400),
                                    (480, 900, 544), (514, 1070, 592), (200, 900, 1296)):
            with self.subTest(width=width, height=height):
                self.assertEqual(mask_size(width=width, height=height), (288, long))
                self.assertEqual(mask_size(width=height, height=width), (long, 288))
        for width, height in ((1, 64), (0, 12), (5000, 5000)):
            with self.assertRaises(ValueError):
                mask_size(width=width, height=height)

    def test_matches_staged_q11_before_bgr_normalization(self):
        rng = np.random.default_rng(2026)
        for width, height in ((1080, 1920), (1920, 1080), (480, 640), (90, 160), (288, 288)):
            with self.subTest(width=width, height=height):
                frame = rng.integers(256, size=(height, width, 4), dtype=np.uint8)
                size = blit_size(width=width, height=height, short=360)
                target = mask_size(width=width, height=height)
                blit = resize_rgba(frame=frame, size=size)
                bgr = resize_rgba(frame=blit, size=target)[..., 2::-1]
                session = Mock()
                session.run.return_value = [np.zeros((1, 2, *target[::-1]), np.float32)]
                with patch("filter_scene_worker.load_session", return_value=session):
                    segmenter = SceneSegmenter(kind="portrait-video", short=360, path="pack")
                mask = segmenter.frame(frame)
                self.assertEqual(mask.shape, target[::-1])
                self.assertEqual(mask.dtype, np.uint8)
                self.assertFalse(mask.any())
                tensor = session.run.call_args.args[1]["data"]
                self.assertTrue(tensor.flags.c_contiguous)
                np.testing.assert_array_equal(tensor[0].transpose(1, 2, 0), bgr.astype(np.float32) / 128 - 1)

    def test_coverage_gates_only_the_low_probability_fringe(self):
        probability = np.full((8, 8), .04, np.float32)
        self.assertFalse(matte_bytes(probability=probability).any())
        probability[:, 4:] = 1
        mask = matte_bytes(probability=probability)
        self.assertEqual(mask[2, 2], 0)
        self.assertGreater(mask[2, 3], 0)
        self.assertLess(mask[2, 4], 255)
        self.assertTrue((mask[:, 5:] == 255).all())

    def test_missing_or_mutated_pack_never_reaches_graph_rewrite(self):
        with tempfile.TemporaryDirectory() as root, patch("filter_video_matte.dynamic_graph") as rewrite:
            model = Path(root) / "model.onnx"
            for size in (None, 42, 8355515):
                if size:
                    with model.open("wb") as out:
                        out.truncate(size)
                with self.assertRaises(ValueError):
                    load_session(kind="portrait-video", path=root)
            with self.assertRaises(ValueError):
                SceneSegmenter(kind="portrait-video", path=root, short=128)
            rewrite.assert_not_called()

    def test_rejects_nonfinite_wrong_channel_or_transposed_results(self):
        session = Mock()
        video = VideoMatte(session=session)
        rgba = np.zeros((512, 288, 4), np.uint8)
        for result in (np.zeros((1, 1, 512, 288)), np.zeros((1, 2, 288, 512)),
                       np.full((1, 2, 512, 288), np.nan)):
            session.run.return_value = [result]
            with self.assertRaises(ValueError):
                video.frame(rgba=rgba)

    @unittest.skipUnless(os.getenv("QCUT_TEST_VIDEO_MATTE_PACK"), "requires a verified local video pack")
    def test_dynamic_grid_preserves_pinned_square_export(self):
        import onnxruntime as ort

        root = Path(os.environ["QCUT_TEST_VIDEO_MATTE_PACK"])
        dynamic = load_session(kind="portrait-video", path=root)
        original = ort.InferenceSession(str(root / "model.onnx"), providers=["CPUExecutionProvider"])
        data = np.random.default_rng(18).uniform(-1, 1, (1, 3, 288, 288)).astype(np.float32)
        expected = original.run(None, {"data": data})[0]
        actual = dynamic.run(None, {"data": data})[0]
        np.testing.assert_allclose(actual, expected, rtol=0, atol=1e-5)
        for width, height in ((288, 512), (512, 288)):
            frame = np.zeros((height, width, 4), np.uint8)
            self.assertEqual(VideoMatte(session=dynamic).frame(rgba=frame).shape, (height, width))


if __name__ == "__main__":
    unittest.main()
