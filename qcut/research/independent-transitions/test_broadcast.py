"""Broadcast sprite cameras, phase boundaries and local media isolation."""

import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires Pillow and NumPy")
class BroadcastTests(MediaFixture):
    def configure(self, mode, frames):
        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode=mode, frames=frames)

    def plate(self, name, color, size=(2, 2)):
        from PIL import Image

        path = self.resource.parent.parent / name
        path.parent.mkdir(parents=True, exist_ok=True)
        Image.new("RGBA", size, color).save(path)
        return path

    def test_lines_select_numbered_frames_with_a_gap(self):
        self.configure("tv-lines", 15)
        for number in (0, *range(2, 16)):
            self.plate(f"AmazingFeature/seq/11/11_{number:05d}.png", (number, 91, 33, 255))
        self.build()
        frames = self.render("seq-unit", n=41, width=17, height=11)
        self.assertEqual(frames[12], (0, 91, 33, 255))
        self.assertEqual(frames[20], (8, 91, 33, 255))
        self.assertEqual(frames[27], (14, 91, 33, 255))
        self.assertNotEqual(frames[28][1], 91)
        self.assertNotEqual(frames[1], A)

    def test_lines_uses_scanline_phase_and_normalized_yuv(self):
        self.configure("tv-lines", 15)
        for number in (0, *range(2, 16)):
            self.plate(f"AmazingFeature/seq/11/11_{number:05d}.png", A)
        self.build()
        source = np.full((32, 320, 4), (0, 0, 0, 255), dtype=np.uint8)
        source[:, 1::2, :3] = 255
        source[0, 0, :3] = 35
        frames = self.render_frames(source, source, preset="seq-unit", n=40)
        # The first row samples the clamped border. Red lands just above 10.5.
        self.assertEqual(tuple(frames[1, 0, 2]), (11, 10, 11, 255))
        # Row 23 resolves the two scanline phases onto adjacent vertical stripes.
        self.assertEqual(tuple(frames[1, 23, 34]), (40, 40, 40, 255))
        self.assertEqual(tuple(frames[1, 23, 35]), (215, 215, 215, 255))

    def test_lines_half_alpha_plate_uses_left_backing_after_cut(self):
        self.configure("tv-lines", 15)
        for number in (0, *range(2, 16)):
            self.plate(f"AmazingFeature/seq/11/11_{number:05d}.png", (0, 0, 255, 128))
        self.build()
        frames = self.render("seq-unit", n=11)
        self.assertEqual(frames[4], (90, 10, 64, 255))
        self.assertEqual(frames[6], frames[4])

    def test_blocks_crop_rounds_before_second_sample(self):
        from PIL import Image

        self.configure("tv-blocks", 1)
        rows = np.empty((300, 480, 4), dtype=np.uint8)
        rows[::2] = (0, 1, 247, 255)
        rows[1::2] = (1, 2, 248, 255)
        wide = self.plate("AmazingFeature/seq/12/11_00005.png", A)
        Image.fromarray(rows).save(wide)
        self.plate("AmazingFeature/seq/12/22_00004.png", B, (295, 480))
        self.build()
        # The 295-row crop samples halfway between source rows.
        frame = self.render("seq-unit", n=3, width=16, height=9)[1]
        self.assertEqual(frame, (1, 2, 247, 255))

    def test_blocks_crop_and_restore_original_source(self):
        self.configure("tv-blocks", 1)
        wide, tall = (54, 161, 45, 255), (87, 40, 135, 255)
        self.plate("AmazingFeature/seq/12/11_00005.png", wide, (480, 300))
        self.plate("AmazingFeature/seq/12/22_00004.png", tall, (295, 480))
        self.build()
        for w, h, expected in ((16, 9, wide), (9, 16, tall), (1, 1, wide)):
            with self.subTest(size=(w, h)):
                frames = self.render("seq-unit", n=21, width=w, height=h)
                self.assertEqual(frames[1], A)
                self.assertEqual(frames[10], expected)
                self.assertEqual(frames[-2], B)

    def test_tile_clock_holds_last_frame_and_selects_square_as_tall(self):
        self.configure("black-tiles", 22)
        for folder, prefix, value in (("16-9", "heng", 21), ("9-16", "shu", 42)):
            for i in range(1, 23):
                self.plate(f"AmazingFeature/xshader/resource1/seq{folder}/{prefix}{i}.png",
                           (i, value, 17, 255))
        self.build()
        for w, h, value in ((12, 7, 21), (7, 12, 42), (3, 3, 42)):
            frames = self.render("seq-unit", n=45, width=w, height=h)
            self.assertEqual(frames[22], (13, value, 17, 255))
            self.assertEqual(frames[23], frames[22])
            self.assertEqual(frames[1], A)
            self.assertEqual(frames[-2], B)

    def test_snow_chroma_and_repeatability(self):
        self.configure("snow-glitch", 1)
        self.plate("AmazingAuto_out/xshader/resource1/noiseTexture.png", (126, 126, 126, 255))
        self.build()
        frames = self.render("seq-unit", n=21)
        self.assertEqual(frames, self.render("seq-unit", n=21))
        self.assertGreater(frames[10][0], frames[10][2])
        self.assertLess(frames[11][0], frames[11][2])
        self.assertEqual(frames[11][3], 255)

    def test_invalid_timing_and_missing_plate(self):
        self.configure("tv-lines", 14)
        with self.assertRaisesRegex(ValueError, "broadcast timing"):
            self.build()
        self.configure("tv-lines", 15)
        with self.assertRaises(FileNotFoundError):
            self.build()

    def test_refuse_plate_outside_package(self):
        self.configure("snow-glitch", 1)
        path = self.plate("AmazingAuto_out/xshader/resource1/noiseTexture.png", A)
        outside = self.root / "outside.png"
        path.rename(outside)
        path.symlink_to(outside)
        with self.assertRaisesRegex(ValueError, "outside"):
            self.build()

    def test_refuse_directory_in_place_of_single_frame(self):
        self.configure("snow-glitch", 1)
        name = "AmazingAuto_out/xshader/resource1/noiseTexture.png"
        self.plate(name + "/0.png", A)
        self.plate(name + "/1.png", B)
        with self.assertRaisesRegex(ValueError, "regular file"):
            self.build()

    def test_refuse_plate_alias_inside_package(self):
        self.configure("snow-glitch", 1)
        path = self.plate("AmazingAuto_out/xshader/resource1/noiseTexture.png", A)
        original = path.rename(path.with_name("source.png"))
        path.symlink_to(original)
        with self.assertRaisesRegex(ValueError, "regular file"):
            self.build()
