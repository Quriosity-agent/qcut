"""Build the independent arithmetic kernel and check synthetic five-point poses."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

import numpy as np


ROOT = Path(__file__).resolve().parents[1]
KERNEL = ROOT.parents[2] / "electron" / "qcut-independent-effect" / "face-epnp.c"
sys.path.insert(0, str(ROOT))
from effect_face_epnp import load_solver


def sample():
    return {
        "xyz": np.array([[-1, .5, .5], [1, .75, .25], [0, 0, 1], [.5, -1, .625], [-.5, -1, .75]]),
        "image": np.array([[381, 500], [579, 551], [460, 612], [498, 740], [379, 695]], np.float64),
        "camera": np.array([[1280, 0, 360], [0, 1280, 640], [0, 0, 1]], np.float64),
    }


@unittest.skipUnless(sys.platform in ("darwin", "linux") and shutil.which("cc"), "C compiler required")
class EffectEpnpTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.root = Path(temp.name).resolve()
        cls.library = cls.root / ("pose.dylib" if sys.platform == "darwin" else "pose.so")
        shared = ["-dynamiclib"] if sys.platform == "darwin" else ["-fPIC", "-shared"]
        subprocess.run(["cc", "-O2", "-ffp-contract=off", "-fvisibility=hidden", *shared,
                        str(KERNEL), "-o", str(cls.library), "-lm"], check=True)
        cls.solve = staticmethod(load_solver(path=cls.library))

    def test_noisy_points_retain_the_five_point_basis(self):
        inputs = sample()
        originals = {key: value.copy() for key, value in inputs.items()}
        rotation, translation = self.solve(**inputs)
        np.testing.assert_allclose(rotation.ravel(), [3.040553591, .482290516, .474152685], atol=2e-8, rtol=0)
        np.testing.assert_allclose(translation.ravel(), [.692686387, -.329346236, 11.119841762], atol=2e-8, rtol=0)
        for key in inputs:
            np.testing.assert_array_equal(inputs[key], originals[key])

    def test_recovers_a_projected_pose(self):
        import cv2

        inputs = sample()
        r = np.array([.375, -.5, .25])
        t = np.array([.5, .25, 11.])
        inputs["image"] = cv2.projectPoints(inputs["xyz"], r, t, inputs["camera"], None)[0].reshape(5, 2)
        rotation, translation = self.solve(**inputs)
        self.assertEqual((rotation.shape, translation.shape), ((3, 1), (3, 1)))
        np.testing.assert_allclose(rotation.ravel(), r, atol=3e-6)
        np.testing.assert_allclose(translation.ravel(), t, atol=3e-6)

    def test_rejects_unusable_candidates_and_recovers(self):
        inputs = sample()
        inputs["xyz"].fill(0)
        self.assertIsNone(self.solve(**inputs))
        inputs = sample()
        inputs["camera"][0, 0] = 0
        self.assertIsNone(self.solve(**inputs))
        self.assertIsNotNone(self.solve(**sample()))

    def test_typed_contiguous_buffers_required_for_native_calls(self):
        for key, value in sample().items():
            for invalid in (None, value[:-1], value.astype(np.float32), value[::-1], value + np.nan):
                with self.subTest(key=key), self.assertRaises(ValueError):
                    self.solve(**{**sample(), key: invalid})

    def test_missing_relative_and_linked_libraries_are_rejected(self):
        linked = self.root / "alias"
        linked.symlink_to(self.library)
        for path in (self.root / "absent", self.root, linked, Path(self.library.name)):
            with self.assertRaises(ValueError):
                load_solver(path=path)
