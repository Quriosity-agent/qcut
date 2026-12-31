"""Exercise the flip composition with a generated brightness cube."""

import subprocess
import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class FlipRushTests(MediaFixture):
    def table(self, width=289, level=32):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="flip-rush", frames=1)
        folder = self.resource.parent / "effects/lumi_adjust/resource"
        folder.mkdir(parents=True, exist_ok=True)
        atlas = np.full((374, width, 3), 255, dtype=np.uint8)
        atlas[:17] = level
        Image.fromarray(atlas).save(folder / "lut_combine_all.png")
        self.build(replace=True)

    def test_constant_inputs_and_repeatability(self):
        self.table()
        for w, h in ((1, 1), (49, 27), (27, 49)):
            with self.subTest(size=(w, h)):
                frames = self.render("seq-unit", n=41, width=w, height=h)
                self.assertEqual(frames[1], A)
                self.assertEqual(frames[-2], B)
                self.assertTrue(all(pixel[3] == 255 for pixel in frames))
                if w == 1:
                    # Clamping a tiny viewport to one texel keeps coverage. The disk
                    # still attenuates the dark channel on these four exposure ticks.
                    expected = [A] * 19 + [B] * 22
                    for tick in (25, 27, 31, 32):
                        expected[tick] = (0, 19, 200, 255)
                    self.assertEqual(frames, expected)
                else:
                    self.assertGreater(len(set(frames)), 6)
                self.assertEqual(frames, self.render("seq-unit", n=41, width=w, height=h))

    def test_card_projection_and_source_change_at_the_center(self):
        self.table()
        for w, h in ((49, 27), (27, 49)):
            with self.subTest(size=(w, h)):
                y, x = np.indices((h, w))
                first = np.full((h, w, 4), A, np.uint8)
                second = np.full_like(first, B)
                first[..., 1] = second[..., 1] = 10 + 130 * x // (w - 1) + 65 * y // (h - 1)
                frames = self.render_frames(first, second, preset="seq-unit", n=41)
                cy, cx = h // 2, w // 2
                # Frames 18 and 19 straddle the 0.666667 s handoff on the 1.433333 s clock.
                before, after = frames[18:20, cy, cx]
                self.assertGreater(before[0], 150)
                self.assertLess(before[2], 30)
                self.assertLess(after[0], 30)
                self.assertGreater(after[2], 170)
                self.assertLess(frames[19, 0, 0, 2], 50)
                green = frames[:, cy, :, 1].astype(int)
                self.assertLess(green[16, cx + 4] - green[16, cx], -12)
                self.assertGreater(green[22, cx + 4] - green[22, cx], 25)
                self.assertTrue((frames[..., 3] == 255).all())

    def test_return_reflects_the_inset_stripe_past_the_right_edge(self):
        self.table()
        first = np.full((45, 801, 4), A, np.uint8)
        second = np.full_like(first, (0, 0, 200, 255))
        second[:, -5:-1, 1] = 200
        frames = self.render_frames(first, second, preset="seq-unit", n=11)
        # At 90% the rightmost sample crosses the card edge by more than a texel.
        green = frames[9, 22, :, 1]
        self.assertGreater(green[-1], 100)
        self.assertLess(green[-2], 10)
        self.assertGreater(green[-4], 180)
        self.assertEqual(green[0], 0)

    def test_negative_grade_only_affects_exposed_background(self):
        self.table(level=15)
        dark = self.render("seq-unit", n=31, width=54, height=96)
        self.table(level=158)
        bright = self.render("seq-unit", n=31, width=54, height=96)
        self.assertEqual(dark[:3], bright[:3])
        self.assertGreater(bright[15][1] - dark[15][1], 100)
        self.assertEqual(dark[-4:], bright[-4:])

    def test_reduced_viewport_interpolates_across_grade_slices(self):
        y, x = np.mgrid[:17, :289]
        identity = np.stack((x % 17, y, x // 17), axis=-1)
        self.table(level=np.rint(identity * (255 / 16)).astype(np.uint8))
        gray = (10, 10, 10, 255)

        def corner(width):
            return self.render("seq-unit", n=11, width=width, height=80, colors=(gray, gray))[4]

        # At 70% resolution the two widths land on opposite sides of a green slice seam.
        np.testing.assert_allclose(corner(256), (28, 25, 55, 255), atol=1)
        np.testing.assert_allclose(corner(288), gray, atol=1)

    def test_subsampled_lens_and_full_resolution_highlights(self):
        self.table()
        probes = {
            (144, 81): [(126, 85, 136), (125, 81, 154), (255, 181, 142), (255, 145, 143)],
            (81, 144): [(127, 112, 137), (125, 110, 165), (255, 189, 155), (255, 147, 134)],
        }
        for (width, height), expected in probes.items():
            with self.subTest(width=width):
                y, x = np.indices((height, width))
                plate = np.empty((height, width, 4), np.uint8)
                plate[..., 0] = np.where((x + y) % 2, 24, 226)
                plate[..., 1] = np.where(x % 5 < 3, 32, 201)
                plate[..., 2] = np.where(y % 3 < 1, 0, 234)
                plate[..., 3] = 255
                second = np.roll(plate, 1, axis=2)
                second[..., 3] = 255
                frames = self.render_frames(plate, second, preset="seq-unit", n=29)
                # Probe the opaque center across the two lens passes, disk and zoom.
                center = frames[[7, 12, 16, 20], height // 2, width // 2]
                np.testing.assert_allclose(center[:, :3], expected, atol=5)
                self.assertTrue((center[:, 3] == 255).all())

    def test_short_atlas_rejected(self):
        def probe(width):
            self.table(width=width)
            return subprocess.run(
                [self.binary, "--check-presets", "seq-unit"], env=self.env,
                text=True, capture_output=True, timeout=5,
            )

        valid = probe(289)
        self.assertEqual(valid.returncode, 0, valid.stderr)
        short = probe(288)
        self.assertEqual(short.returncode, 1)
        self.assertIn("Flip Rush requires a single 289x374 brightness atlas", short.stderr)
