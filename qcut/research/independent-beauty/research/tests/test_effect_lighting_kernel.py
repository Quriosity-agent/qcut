"""Exercise the application library at its C boundary, including padded borders."""
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
KERNEL = ROOT.parents[2] / "electron" / "qcut-independent-effect" / "effect-flow.cpp"
sys.path.insert(0, str(ROOT))
from effect_light_flow import LightingFlow, _load_level, _matching


@unittest.skipUnless(sys.platform in ("darwin", "linux") and shutil.which("c++") and KERNEL.is_file(),
                     "C++ compiler and application sources required")
class LightingKernelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory = tempfile.TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        cls.library = Path(directory.name).resolve() / "qcut-effect-flow.dylib"
        shared = ["-dynamiclib"] if sys.platform == "darwin" else ["-shared", "-fPIC"]
        subprocess.run(["c++", "-std=c++17", "-O3", "-ffp-contract=on", "-fvisibility=hidden",
                        "-Wall", "-Wextra", "-Werror", *shared, str(KERNEL), "-o", str(cls.library)],
                       check=True)
        cls.compute = staticmethod(_load_level(cls.library))

    def test_null_arrays_invalid_grid_and_nonfinite_initialization_are_rejected(self):
        self.assertEqual(self.compute(32, 32, *([None] * 7)), 0)
        for height, width, value in [(7, 16, 0), (20, 21, 0), (132, 32, 0), (16, 8, np.inf), (8, 8, np.nan)]:
            image = np.zeros((height, width), np.uint8)
            seed = np.full((height, width, 2), value, np.float32)
            with self.subTest(height=height, width=width, initial=value), self.assertRaises(ValueError):
                _matching(compute=self.compute, current=image, previous=image, seed=seed, prior=None)

    def test_constant_areas_keep_the_coarse_displacement_at_every_border(self):
        for height, width in [(8, 8), (16, 12), (52, 28), (104, 56), (128, 128)]:
            image = np.full((height, width), 32, np.uint8)
            seed = np.full((height, width, 2), [20, -20], np.float32)
            motion = _matching(compute=self.compute, current=image, previous=image, seed=seed, prior=None)
            np.testing.assert_array_equal(motion, seed)
            with self.assertRaises(ValueError):
                _matching(compute=self.compute, current=image[:, ::-1], previous=image, seed=seed, prior=None)

    def test_current_to_previous_motion_recovers_a_translation_with_and_without_prior(self):
        rng = np.random.default_rng(31)
        for normal, height in ((True, 416), (False, 384)):
            previous = cv2.resize(rng.integers(0, 256, (height // 4, 56), np.uint8), (224, height))
            current = np.roll(previous, (4, -8), axis=(0, 1))
            flow = LightingFlow(size=(224, height), normal=normal, flow_path=self.library)
            self.assertIsNotNone(flow.compute)
            for _ in range(2):
                motion = flow.calc(current, previous)
                self.assertTrue(np.isfinite(motion).all())
                middle = motion[32:-32, 32:-32]
                np.testing.assert_allclose(np.median(middle, axis=(0, 1)), [8, -4], atol=.45)
                self.assertEqual(flow.prior is not None, normal)


if __name__ == "__main__":
    unittest.main()
