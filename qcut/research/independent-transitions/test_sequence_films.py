"""Synthetic film-plate, camera, motion and color-cube regressions."""

import subprocess
import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires Pillow and NumPy")
class SequenceFilmTests(MediaFixture):
    def create(self, mode, color=(0, 0, 0, 0), cube_size=512):
        from PIL import Image
        from import_sequence_films import FILMS

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode=mode, frames=FILMS[mode][0][1])
        folder = self.resource.parent / "xshader"
        extent = (16, 8) if mode == "fire-up" else (8, 16)
        for index, (name, count) in enumerate(FILMS[mode]):
            path = folder / name
            path.mkdir(parents=True, exist_ok=True)
            for frame in range(count):
                pixel = color if index == 0 else (0, 0, 0, 255 if frame < count // 2 else 0)
                Image.new("RGBA", extent, pixel).save(path / f"{frame}.png")
        if mode.startswith("fire-"):
            size = (cube_size,) * 2
            Image.new("RGBA", size, (0, 0, 0, 255)).save(folder / "resource/filter.png")

    def test_fire_mask_and_lut_in_both_orientations(self):
        for mode in ("fire-up", "fire-side", "fire-center"):
            self.create(mode)
            self.build(replace=True)
            for width, height in ((6, 4), (4, 6)):
                with self.subTest(mode=mode, width=width):
                    frames = self.render("seq-unit", n=5, width=width, height=height)
                    self.assertEqual(frames[1], (54, 6, 0, 255))
                    self.assertEqual(frames[3], (0, 6, 60, 255))

    def test_fire_uses_filtered_color_before_screen_blend(self):
        from PIL import Image
        from import_sequence_films import FILMS

        self.create("fire-up")
        color, count = FILMS["fire-up"][0]
        ramp = np.full((8, 16, 4), (1, 1, 1, 255), dtype=np.uint8)
        ramp[:, 8:] = (2, 2, 2, 255)
        index = count // 2 + 1
        path = self.resource.parent / "xshader" / color / f"{index}.png"
        Image.fromarray(ramp).save(path)
        self.build()
        image = np.full((128, 16, 4), (0, 0, 0, 255), dtype=np.uint8)
        frame = self.render_frames(image, image, preset="seq-unit", n=3)[1]
        self.assertEqual(tuple(frame[0, 7]), (2, 2, 2, 255))

    def test_invalid_cube_or_timing_rejected(self):
        self.create("fire-center", cube_size=511)
        with self.assertRaisesRegex(ValueError, "color cube"):
            self.build()
        self.recipe["frames"] = 61
        with self.assertRaisesRegex(ValueError, "film timing"):
            self.build()

    def test_overlay_and_lens_cut_on_opposite_sides_of_midpoint(self):
        for mode, middle in (("burst", B), ("camera-lens", A)):
            with self.subTest(mode=mode):
                self.create(mode)
                self.build(replace=True)
                self.assertEqual(self.render("seq-unit", n=5), [A, A, middle, B, B])

    def test_lens_startup_uses_premultiplied_plate(self):
        self.create("camera-lens", color=(255, 255, 255, 84))
        self.build()
        frames = self.render("seq-unit", n=41)
        for frame, expected in enumerate(((169, 27, 9, 255), (200, 80, 66, 255)), 1):
            for actual, channel in zip(frames[frame], expected):
                self.assertAlmostEqual(actual, channel, delta=1)

    def test_lens_first_draw_precedes_fisheye_in_short_sequences(self):
        self.create("camera-lens")
        self.build()
        left, right, out = (self.root / name for name in ("a", "b", "short.rgba"))
        width, height = 32, 18
        ramp = b"".join(bytes((8 * x, 20, 0, 255)) for x in range(width)) * height
        left.write_bytes(ramp * 2)
        right.write_bytes(bytes(B) * (3 * width * height))
        subprocess.run([
            self.binary, "--preset", "seq-unit", "--frames", "5", "--width", str(width),
            "--height", str(height), "--input-a", left, "--input-b", right, "--output", out,
        ], check=True, env=self.env, timeout=20)
        self.assertEqual(out.read_bytes()[len(ramp):2 * len(ramp)], ramp)

    def test_fog_uses_red_channel_and_snow_holds_before_motion(self):
        self.create("fog", color=(255, 0, 0, 255))
        self.build()
        self.assertEqual(self.render("seq-unit", n=5), [A, B, B, B, B])
        self.create("snow-slide")
        self.build(replace=True)
        frames = self.render("seq-unit", n=9)
        self.assertEqual(frames[1], A)
        self.assertEqual(frames[-2], B)


if __name__ == "__main__":
    unittest.main()
