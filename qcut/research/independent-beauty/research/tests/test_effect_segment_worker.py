import hashlib
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from effect_mask_network import checked_model
from effect_segment_worker import SceneNormal, SegmentReader, make_reader, pack_planes, segment_layout, segment_options


class SegmentLayoutTests(unittest.TestCase):
    def test_shape_and_orientation_before_the_parser_stride(self):
        for mode, portrait, square in (
                ("parsing", (128, 224), (224, 224)),
                ("light-depth", (224, 384), (384, 384)),
                ("light-normal", (224, 416), (416, 416)),
                ("hair", (128, 224), (128, 128)),
                ("hair-compact", (128, 224), (128, 128))):
            with self.subTest(mode=mode):
                self.assertEqual(segment_layout(mode=mode, width=1080, height=1920), portrait)
                self.assertEqual(segment_layout(mode=mode, width=1920, height=1080), portrait[::-1])
                self.assertEqual(segment_layout(mode=mode, width=1024, height=1024), square)
        self.assertEqual(segment_layout(mode="scene-normal", width=1920, height=1080), (128, 224))
        self.assertEqual(segment_layout(mode="parsing", width=1, height=4096), (16, 224))
        self.assertEqual(segment_layout(mode="hair", width=4096, height=1), (256, 128))
        self.assertEqual(segment_layout(mode="parsing", width=3, height=4), (176, 224))

    def test_invalid_requests_never_allocate_a_texture(self):
        for width, height in ((0, 1), (1, -1), (4097, 1), (1921, 1080), (True, 30), (1, 3.5)):
            with self.assertRaises(ValueError):
                segment_layout(mode="hair", width=width, height=height)
        with self.assertRaises(ValueError):
            segment_layout(mode="hair-extra", width=16, height=16)

    def test_light_normal_alone_requires_silhouette(self):
        for mode, matte in (("light-depth", "other"), ("light-normal", None)):
            with self.assertRaisesRegex(ValueError, "silhouette"):
                make_reader(root=".", mode=mode, size=(224, 384), matte_root=matte)

    def test_only_lighting_accepts_a_helper_and_only_normals_take_a_matte(self):
        flags = ["--lighting-flow", "/bin/qcut-effect-flow.dylib"]
        for mode, matte in (("light-depth", []), ("light-normal", ["/models"])):
            self.assertEqual(segment_options(mode=mode, extra=matte + flags),
                             dict(matte_root=matte[0] if matte else None, flow_path=flags[1]))
            self.assertIsNone(segment_options(mode=mode, extra=matte)["flow_path"])
        for mode, extra in (("hair", flags), ("light-normal", flags), ("light-normal", []),
                            ("light-depth", flags[:1]), ("light-depth", flags * 2),
                            ("light-depth", [*flags[:1], ""]), ("light-normal", flags[:1])):
            with self.assertRaises(ValueError):
                segment_options(mode=mode, extra=extra)

    def test_the_small_camera_and_full_hair_views_reuse_one_network(self):
        with patch("effect_segment_worker.load_mask_network") as load:
            for mode in ("hair", "hair-compact"):
                reader = make_reader(root="/models", mode=mode, size=(128, 224))
                self.assertEqual(reader.mode, mode)
            first, second = load.call_args_list
            self.assertEqual(first, second)
            self.assertEqual(first.kwargs["name"], "effect-hair-skin-v1.npz")


class FeatureTextureTests(unittest.TestCase):
    def test_hair_uses_signed_bgr_and_distinct_unrounded_probability_channels(self):
        frame = np.full((4, 4, 4), [0, 127, 255, 9], np.uint8)
        frame[2, 2] = [255, 0, 127, 57]
        prediction = Mock(return_value={
            "hair_1": {"data": np.full((1, 2, 2, 1), .5, np.float32)},
            "skin": {"data": np.full((1, 2, 2, 1), .25, np.float32)},
        })
        reader = SegmentReader(mode="hair", size=(2, 2), predict=prediction)
        self.assertEqual(reader(rgba=frame), bytes([127, 63, 0, 255]) * 4)
        tensor, storage = prediction.call_args.kwargs["inputs"]["data"]
        self.assertEqual(storage, [1, 7])
        self.assertEqual(tensor.dtype, np.int8)
        np.testing.assert_array_equal(tensor[0, 0, 0], [127, -1, -128])
        np.testing.assert_array_equal(tensor[0, 1, 1], [-1, -128, 127])
        reader.reset()
        reader.size = (2, 3)
        with self.assertRaisesRegex(ValueError, "dimensions"):
            reader(rgba=frame)

    def test_probabilities_saturate_but_byte_planes_remain_unscaled(self):
        for values in (np.array([[[-3., 1.2]]]), np.array([[[0, 255]]], np.uint8)):
            self.assertEqual(pack_planes(probabilities=values), bytes([0, 255, 0, 255]))
        for invalid in (np.ones((3, 4)), np.ones((3, 4, 3)), np.full((3, 4, 2), np.nan)):
            with self.assertRaises(ValueError):
                pack_planes(probabilities=invalid)

    def test_scene_normal_clips_to_bytes_before_box_filtering_and_accepts_landscape(self):
        result = np.zeros((1, 3, 224, 128), np.float32)
        result[:, 0, :, :64] = 6
        result[:, 1] = -2
        session = Mock()
        session.run.return_value = [result]
        reader = SceneNormal(session=session)
        for height, width in ((480, 640), (720, 1280), (32, 23)):
            frame = np.full((height, width, 4), [255, 128, 0, 4], np.uint8)
            tex = np.frombuffer(reader(rgba=frame), np.uint8).reshape(224, 128, 4)
            names, inputs = session.run.call_args.args
            self.assertEqual(names, ["model.model.2.1.2"])
            self.assertEqual(inputs["data"].shape, result.shape)
            np.testing.assert_allclose(inputs["data"][0, :, 0, 0], [0, 128 / 255, 1])
            np.testing.assert_array_equal(tex[0, 64], [192, 0, 128, 255])
            np.testing.assert_array_equal(tex[-1, 0], [255, 0, 128, 255])
            reader.reset()

    def test_scene_normal_rejects_transposed_and_nonfinite_predictions(self):
        session = Mock()
        reader = SceneNormal(session=session)
        for shape in ((1, 3, 128, 224), (1, 3, 224, 128)):
            session.run.return_value = [np.full(shape, np.inf, np.float32)]
            with self.assertRaises(ValueError):
                reader(rgba=np.zeros((64, 64, 4), np.uint8))

    def test_only_checked_regular_files_can_be_opened_as_weights(self):
        with TemporaryDirectory() as folder:
            path = Path(folder, "fixture.npz")
            path.write_bytes(b"fixture")
            digest = hashlib.sha256(b"fixture").hexdigest()
            params = dict(path=path, name=path.name, size=7, digest=digest)
            self.assertEqual(checked_model(**params), b"fixture")
            for invalid in (dict(size=3), dict(digest="0" * 64), dict(name="other.npz")):
                with self.assertRaises(ValueError):
                    checked_model(**(params | invalid))
            link = path.with_name("alias.npz")
            link.symlink_to(path)
            with self.assertRaises(ValueError):
                checked_model(**(params | dict(name=link.name, path=link)))


if __name__ == "__main__":
    unittest.main()
