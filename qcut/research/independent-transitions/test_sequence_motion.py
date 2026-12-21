"""Independent strip motion, reverse strobe and additive glitch tests."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires Pillow and NumPy")
class SequenceMotionTests(MediaFixture):
    def strips(self, mode, directory, count, active=None):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode=mode, frames=count)
        folder = self.resource.parent / "seq" / directory
        folder.mkdir(parents=True)
        for i in range(count):
            color = (255, 255, 255, 255) if i == active else (0, 0, 0, 0)
            Image.new("RGBA", (3, 4), color).save(folder / f"{directory}_{i:03}.png")
        self.build()

    def test_reverse_plate_clock_and_center_cut(self):
        self.strips("white-strobe", "shanbai", 8, active=6)
        for width, height in ((1, 1), (8, 14), (14, 8)):
            with self.subTest(size=(width, height)):
                frames = self.render("seq-unit", n=17, width=width, height=height)
                self.assertEqual([i for i, color in enumerate(frames) if color[1] > 200], [3, 4])
                raw = (self.root / "seq-unit.rgba").read_bytes()
                data = np.frombuffer(raw, dtype=np.uint8).reshape(17, height, width, 4)
                centers = data[:, height // 2, width // 2]
                self.assertEqual(centers[7:10].tolist(), [list(A), list(B), list(B)])
                if width > 1:
                    self.assertLess(frames[8][2], B[2])

    def test_wave_light_inversion_and_strip_hold(self):
        self.strips("wave-glitch", "line", 14, active=13)
        frames = self.render("seq-unit", n=41, width=10, height=16)
        self.assertEqual(frames[1], A)
        self.assertGreater(frames[5][0], A[0])
        self.assertGreater(frames[13][2], frames[13][0])
        self.assertGreater(frames[13][0], 30)
        self.assertEqual(frames[21], B)
        self.assertEqual(frames[23:40], [(255, 255, 255, 255)] * 17)

    def test_wave_rejects_short_strip(self):
        self.strips("white-strobe", "shanbai", 8)
        path = self.root / "seq-unit.qcae"
        pack = path.read_bytes()
        self.assertIn(b"white-strobe", pack)
        path.write_bytes(pack.replace(b"white-strobe", b"wave-glitch "))
        self.probe_failure("seq-unit")

    def test_staggered_triple_flash_without_media(self):
        for w, h in ((48, 27), (27, 48)):
            with self.subTest(size=(w, h)):
                self.render("lua-triple-flash", n=21, width=w, height=h)
                raw = (self.root / "lua-triple-flash.rgba").read_bytes()
                data = np.frombuffer(raw, dtype=np.uint8).reshape(21, h, w, 4)
                centers = data[:, h // 2, [w // 6, w // 2, 5 * w // 6]]
                self.assertEqual(centers[5, :, 2].tolist(), [255, 0, 0])
                self.assertEqual(centers[10, :, 2].tolist(), [200, 249, 0])
                self.assertEqual(centers[15, :, 2].tolist(), [200, 200, 255])
                self.assertTrue(np.all(centers[19] == B))
                self.assertTrue(np.all(data[:, :, :, 3] == 255))

    def test_overscan_respects_maximum_sampler_height(self):
        self.render("lua-triple-flash", n=3, width=1, height=16384)
        data = (self.root / "lua-triple-flash.rgba").read_bytes()
        self.assertEqual(len(data), 3 * 16384 * 4)
