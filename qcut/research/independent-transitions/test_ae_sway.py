"""Check glow, zero-aperture motion and centered waves with generated footage."""

import unittest

from test_ae_media import A, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class SwayGraphTest(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")
        self.path = [[0, 1, 0, 0, 1, 1, .5, .5, .5, .5, 1, .5, 1, .5]]

    def sample(self, op, **params):
        self.recipe["graph"] = [dict(id="result", op=op, **params)]
        self.build(replace=True)
        self.render(n=3, width=64, height=32)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 32, 64, 4)[1]

    def test_sway_uses_current_and_prior_pose(self):
        delayed = self.sample("sway", path=self.path, lag=.5, weight=.5)
        current = self.sample("sway", path=self.path)
        self.assertTrue((delayed[:, :8] == 0).all())
        self.assertTrue((delayed[:, 8:16] == A).all())
        self.assertTrue((current[:, :16] == 0).all())
        self.assertTrue((current[:, 16:] == A).all())

    def test_zero_radius_flashes_red_channel_only(self):
        bright = self.sample("spectral-glow", radius=0, resolution=.6, amount=1)
        self.assertTrue((bright == (255, 20, 0, 255)).all())
        self.assertTrue((self.sample("spectral-glow", amount=0) == A).all())

    def test_center_wave_preserves_interior_and_antialiases_edges(self):
        still = self.sample("center-wave", amount=0)
        self.assertEqual(tuple(still[16, 32]), A)
        self.assertEqual(still[16, 0, 3], 227)
        displaced = self.sample("center-wave", amount=8, frequency=0, phase=.25,
                                wavelength=8192)
        self.assertEqual(tuple(displaced[16, 32]), A)
        self.assertEqual(displaced[16, -1, 3], 0)
        self.assertEqual(displaced[16, 0, 3], 255)

    def test_reject_invalid_curves_and_sampling_scales(self):
        for op, params in (("sway", {"path": []}), ("sway", {"path": self.path, "weight": 2}),
                           ("center-wave", {"wavelength": 0}), ("center-wave", {"phase": 2}),
                           ("spectral-glow", {"radius": .5}), ("spectral-glow", {"resolution": 0}),
                           ("spectral-glow", {"amount": float("nan")})):
            with self.subTest(op=op, params=params), self.assertRaises(ValueError):
                self.sample(op, **params)


if __name__ == "__main__":
    unittest.main()
