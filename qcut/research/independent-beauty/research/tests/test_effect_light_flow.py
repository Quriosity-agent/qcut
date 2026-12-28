import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import effect_light_flow as lighting
from effect_light_sequence import LightingSequence


class LightingFlowTests(unittest.TestCase):
    def test_portraits_choose_width_bound_and_landscape_keeps_auto_mode(self):
        for size, levels in [((224, 416), (3, 4)), ((224, 384), (3, 4)), ((128, 384), (2, 4)),
                             ((416, 224), (4, 4)), ((384, 384), (4, 4)), ((224, 320), (3, 3))]:
            with self.subTest(size=size):
                self.assertEqual(lighting._level_count(*size), levels)

    def test_missing_native_helper_preserves_zero_motion_across_overlapping_views(self):
        for size in [(128, 384), (224, 416), (224, 384), (416, 224)]:
            with self.subTest(size=size):
                flow = lighting.LightingFlow(size=size, normal=True)
                image = np.zeros(size[::-1], np.uint8)
                motion = flow.calc(image, image)
                self.assertEqual(motion.shape, (*image.shape, 2))
                np.testing.assert_array_equal(motion, 0)
                self.assertIsNotNone(flow.prior)
                with self.assertRaisesRegex(ValueError, "planes"):
                    flow.calc(image, image[:-1])

    def test_native_branch_visits_coarse_then_fine_and_prior_is_only_for_normals(self):
        for normal in (True, False):
            with patch.object(lighting, "_load_level", return_value=Mock()), \
                    patch.object(lighting, "_matching", side_effect=lambda **kw: kw["seed"]) as match:
                flow = lighting.LightingFlow(size=(224, 416), normal=normal)
                image = np.zeros((416, 224), np.uint8)
                flow.calc(image, image)
                motion = flow.calc(image, image)
                calls = match.call_args_list
                self.assertEqual([c.kwargs["current"].shape for c in calls],
                                 [(52, 28), (104, 56)] * 2)
                self.assertEqual([c.kwargs["prior"] is not None for c in calls],
                                 [False, False, normal, normal])
                np.testing.assert_array_equal(motion, 0)

    def test_reset_discards_gray_motion_and_output(self):
        reader = LightingSequence(session=None, size=(224, 416), silhouette=lambda: None)
        image = np.zeros((416, 224, 4), np.uint8)
        image[..., 0] = 255
        current = np.ones((416, 224, 3), np.float32)
        reader.track(image=image, current=current)
        np.testing.assert_array_equal(reader.gray, 76)
        reader.track(image=image, current=current)
        self.assertIsNotNone(reader.flow.prior)
        reader.reset()
        self.assertIsNone(reader.previous)
        self.assertIsNone(reader.gray)
        self.assertIsNone(reader.flow.prior)

    def test_unexpected_library_names_and_symlinks_are_rejected(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(lighting.ctypes, "CDLL") as loader:
            path = Path(directory) / "qcut-effect-flow.dylib"
            self.assertIsNone(lighting._load_level(path))
            path.symlink_to("another.dylib")
            for bad in (path, path.name, path.with_suffix(".so")):
                with self.assertRaisesRegex(ValueError, "path"):
                    lighting._load_level(bad)
            loader.assert_not_called()


if __name__ == "__main__":
    unittest.main()
