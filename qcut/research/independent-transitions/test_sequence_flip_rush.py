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

    def test_flip_handoff_and_mirrored_return(self):
        self.table()
        for w, h in ((1, 1), (49, 27), (27, 49)):
            with self.subTest(size=(w, h)):
                frames = self.render("seq-unit", n=41, width=w, height=h)
                self.assertEqual(frames[1], A)
                self.assertEqual(frames[-2], B)
                self.assertTrue(all(pixel[3] == 255 for pixel in frames))
                if w == 1:
                    self.assertEqual(set(frames), {A, B})
                else:
                    self.assertGreater(len(set(frames)), 6)
                self.assertEqual(frames, self.render("seq-unit", n=41, width=w, height=h))

    def test_negative_grade_only_affects_exposed_background(self):
        self.table(level=15)
        dark = self.render("seq-unit", n=31, width=54, height=96)
        self.table(level=158)
        bright = self.render("seq-unit", n=31, width=54, height=96)
        self.assertEqual(dark[:3], bright[:3])
        self.assertGreater(bright[15][1] - dark[15][1], 100)
        self.assertEqual(dark[-4:], bright[-4:])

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
