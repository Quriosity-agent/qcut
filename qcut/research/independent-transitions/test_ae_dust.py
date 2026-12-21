"""Coverage and lifetime of the masked dust particle layer."""

import unittest

from test_ae_media import A, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class DustTests(MediaFixture):
    def render_dust(self, level, progress, width=80, height=45):
        self.recipe.pop("base", None)
        self.recipe.pop("layers", None)
        self.recipe["graph"] = [
            dict(id="mask", op="fill", inputs=["A"], color=[level] * 3),
            dict(id="sprites", op="dust-disperse", inputs=["A", "mask"], amount=progress),
        ]
        self.build(replace=True)
        self.render(width=width, height=height, n=3)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, height, width, 4)[1]

    def test_mask_extremes_and_single_pixel_coverage(self):
        for w, h in ((1, 1), (27, 48), (48, 27)):
            with self.subTest(size=(w, h)):
                self.assertTrue((self.render_dust(255, .5, w, h) == A).all())
                self.assertFalse(self.render_dust(0, .5, w, h).any())

    def test_sprite_overlap_is_deterministic_and_fades_both_color_and_alpha(self):
        frame = self.render_dust(128, .5)
        np.testing.assert_array_equal(frame, self.render_dust(128, .5))
        alpha = frame[:, :, 3]
        self.assertTrue((alpha == 0).any())
        self.assertTrue(((alpha > 0) & (alpha < 160)).any())
        self.assertTrue((alpha > 190).any())
        self.assertTrue((frame[:, :, 0][alpha == 0] <= 10).all())
        self.assertFalse(self.render_dust(128, .9).any())

    def test_extreme_aspect_does_not_expand_unbounded_particle_count(self):
        import subprocess
        with self.assertRaises(subprocess.CalledProcessError):
            self.render_dust(128, .5, 1, 100)

    def test_rejects_out_of_range_progress(self):
        for progress in (-.001, 1.1):
            with self.subTest(progress=progress), self.assertRaises(ValueError):
                self.render_dust(128, progress)


if __name__ == "__main__":
    unittest.main()
