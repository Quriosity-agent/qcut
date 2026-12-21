"""Arc flash test plates isolate source selection, screening and cube intensity."""

import unittest

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ArcFlashTests(MediaFixture):
    def plates(self, size=512, *, isolate_arc=False):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="arc-flash", frames=41,
                           resourceId="123", packageHash="a" * 32)
        folder = self.resource.parent / "seq/guangxiao"
        folder.mkdir(parents=True)
        for i in range(41):
            green = 0 if isolate_arc else 3 * i
            Image.new("RGB", (600, 600), (0, green, 0)).save(folder / f"guangxiao_{i+37:04}.png")
        image = self.resource.parent / "image"
        image.mkdir()
        if isolate_arc:
            y, x = np.indices((size, size))
            rgb = np.stack((x % 64, y % 64, 8 * (y // 64) + x // 64), axis=-1)
            cube = Image.fromarray(np.rint(rgb * (255 / 63)).astype(np.uint8))
        else:
            cube = Image.new("RGB", (size, size), (0, 20, 0))
        cube.save(image / "filter1.png")
        self.build()

    def test_clock_cut_and_grade(self):
        self.plates()
        frames = self.render("seq-unit", n=41, width=17, height=9)
        self.assertEqual(frames[1], (180, 23, 0, 255))
        self.assertEqual(frames[13], (90, 56, 0, 255))
        self.assertEqual(frames[14], (0, 59, 100, 255))
        self.assertEqual(frames[39], (0, 128, 200, 255))

    def test_edge_glows_across_cut_then_clears_on_flat_frame(self):
        self.plates(isolate_arc=True)
        edge = np.full((256, 256, 4), 255, np.uint8)
        edge[:, :128, :3] = 0
        right = np.zeros((11, 256, 256, 4), np.uint8)
        right[..., 3] = 255
        right[0] = edge[:, ::-1]
        frames = self.render_frames(edge, right, preset="seq-unit", n=21)

        # The edge reverses at p=.35. Both dark strips lie beyond the camera shake.
        for index, strip in ((6, slice(64, 104)), (7, slice(160, 200))):
            with self.subTest(frame=index):
                halo = frames[index, :, strip, :3]
                self.assertGreater(np.count_nonzero(halo > 10), 200)
                self.assertLess(int(halo.max()), 128)
        # The first right frame is held through the midpoint, then the same renderer sees black.
        self.assertTrue(frames[10, :, 160:, :3].any())
        np.testing.assert_array_equal(frames[11], right[1])

    def test_malformed_cube(self):
        self.plates(size=256)
        self.probe_failure("seq-unit", message="Arc Flash requires a single 512x512 color cube")


if __name__ == "__main__":
    unittest.main()
