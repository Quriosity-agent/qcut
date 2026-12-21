"""Exercise RGB trajectories and the two-stage grade without bundled LUTs."""

import unittest

from test_ae_media import B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class GlitchBlurTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe = dict(id="seq-unit", mode="glitch-blur", frames=1,
                           resourceId="123", packageHash="a" * 32)
        self.adjust = self.resource.parent / "effects/lumi_adjust"

    def tables(self, *, second_curve=None, width=256, invert_brightness=False):
        from PIL import Image

        for subfolder in ("resource", "image"):
            (self.adjust / subfolder).mkdir(parents=True)
        y, x = np.mgrid[:374, :289]
        atlas = np.stack((x % 17, y % 17, x // 17), axis=-1) * (255 / 16)
        if invert_brightness:
            atlas[:17] = 17
            atlas[17:34] = 211
        Image.fromarray(atlas.round().astype(np.uint8)).save(
            self.adjust / "resource/lut_combine_all.png"
        )
        curve = np.tile(np.arange(width, dtype=np.uint8), (100, 1))
        Image.fromarray(curve).save(self.adjust / "image/p1.png")
        if second_curve is not None:
            curve.fill(second_curve)
        Image.fromarray(curve).save(self.adjust / "image/p2.png")
        self.build()

    def test_identity_grade_preserves_straight_adjustment(self):
        self.tables()
        color = (32, 16, 8, 128)
        frames = self.render("seq-unit", n=33, width=17, height=13, colors=(color, color))
        self.assertEqual(frames[3], (37, 19, 9, 254))

    def test_cut_before_midpoint(self):
        self.tables()
        for width, height in ((1, 1), (96, 54), (54, 96)):
            with self.subTest(width=width, height=height):
                frames = self.render("seq-unit", n=41, width=width, height=height)
                self.assertEqual(frames[14], (198, 22, 0, 255))
                self.assertEqual(frames[15], (0, 22, 220, 255))
                self.assertEqual(frames[22:], [B] * 19)

    def test_signed_atlas_rows(self):
        self.tables(invert_brightness=True)
        frames = self.render("seq-unit", n=41, width=13, height=17)
        for i, target in [(1, (61, 10, 4)), (10, (131, 38, 27)), (15, (23, 43, 219))]:
            with self.subTest(frame=i):
                for actual, expected in zip(frames[i], target):
                    self.assertLessEqual(abs(actual - expected), 1)

    def test_curve_fades_out_and_does_not_affect_endpoints(self):
        self.tables(second_curve=93)
        frames = self.render("seq-unit", n=41, width=9, height=13)
        self.assertEqual(frames[1], (93, 93, 93, 255))
        self.assertEqual(frames[15], (30, 45, 179, 255))
        self.assertEqual(frames[20], (5, 24, 194, 255))
        self.assertEqual(frames[21], B)

    def test_reject_wrong_curve_dimensions(self):
        self.tables(width=255)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
