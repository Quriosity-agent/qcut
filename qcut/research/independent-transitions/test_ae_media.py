"""Independent host regressions using only generated images and synthetic video."""

import os
from pathlib import Path
import shlex
import shutil
import subprocess
import tempfile
import unittest

try:
    import numpy as np
    from PIL import Image
except ImportError:
    np = None

HERE = Path(__file__).resolve().parent
A = (180, 20, 0, 255)
B = (0, 20, 200, 255)


class MediaFixture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = tempfile.TemporaryDirectory()
        cls.addClassCleanup(folder.cleanup)
        cls.binary = Path(folder.name) / "qcut-ae"
        subprocess.run([
            *shlex.split(os.environ.get("CXX") or "c++"), "-std=c++20", "-O2",
            "-DQCUT_AE_MEDIA", HERE / "transition-cli.cpp", "-lz", "-o", cls.binary,
        ], check=True, timeout=120)

    def setUp(self):
        work = tempfile.TemporaryDirectory(prefix="图层 ")
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.env = {**os.environ, "QCUT_TRANSITION_MEDIA_ROOT": str(self.root)}
        self.recipe = dict(id="ae-unit", resourceId="123", packageHash="a" * 32,
                           seconds=1, base="A", layers=[
                               dict(source="B", asset="test", fps=4, matte="alpha")
                           ])
        self.resource = self.root / "123" / ("a" * 32) / "AmazingFeature" / "resource"
        self.seq = self.resource / "seq" / "test"
        self.seq.mkdir(parents=True)

    def build(self, **kwargs):
        from import_ae_media import compile_pack
        return compile_pack(self.recipe, self.root, self.root, **kwargs)

    def probe_failure(self, name, *, message=None):
        result = subprocess.run([self.binary, "--check-presets", name], env=self.env,
                                text=True, capture_output=True, timeout=5)
        self.assertEqual(result.returncode, 1)
        self.assertTrue(result.stderr.strip())
        if message is not None:
            self.assertIn(message, result.stderr)

    def render(self, preset="ae-unit", n=9, width=3, height=5, *, colors=None):
        colors = (A, B) if colors is None else colors
        stride = width * height
        pixels = self._render_video(preset, n, width, height,
                                    bytes(colors[0]) * (n // 2 * stride),
                                    bytes(colors[1]) * ((n - n // 2) * stride))
        return [tuple(pixels[i:i + 4]) for i in range(0, len(pixels), stride * 4)]

    def render_frames(self, left, right, *, preset="ae-unit", n=9):
        """Accept one RGBA image or a time-ordered stack per side of the cut."""
        height, width = left.shape[-3:-1]

        def video(images, count):
            self.assertEqual(images.dtype, np.uint8)
            shape = (height, width, 4)
            if images.shape == shape:
                return images.tobytes() * count
            self.assertEqual(images.shape, (count, *shape))
            return images.tobytes()

        pixels = self._render_video(preset, n, width, height, video(left, n // 2),
                                    video(right, n - n // 2))
        return np.frombuffer(pixels, dtype=np.uint8).reshape(n, height, width, 4)

    def _render_video(self, preset, n, width, height, first, second):
        left, right, out = (self.root / name for name in ("a", "b", preset + ".rgba"))
        stride = width * height
        left.write_bytes(first)
        right.write_bytes(second)
        out.unlink(missing_ok=True)
        subprocess.run([
            self.binary, "--preset", preset, "--frames", str(n), "--width", str(width),
            "--height", str(height), "--input-a", left, "--input-b", right, "--output", out,
        ], check=True, env=self.env, timeout=20)
        pixels = out.read_bytes()
        self.assertEqual(len(pixels), 4 * stride * n)
        self.assertEqual(pixels[:4 * stride], first[:4 * stride])
        # Even windows end one tick before the endpoint on the symmetric cut clock.
        if n % 2:
            self.assertEqual(pixels[-4 * stride:], second[-4 * stride:])
        return pixels


class HostTests(MediaFixture):
    def test_directional_native_plateaus_and_center_hold(self):
        cases = {
            "star-zoom": [(55, 19, 137), (0, 19, 200), (0, 19, 200), (0, 19, 200)],
            "glow-zoom": [(202, 22, 0), (0, 19, 204), (0, 19, 202), (0, 20, 200)],
            "square-blur-ii": [(185, 19, 0), (211, 23, 0), (0, 23, 229), (0, 20, 206)],
            "vertical-stretch": [(187, 20, 0), (232, 26, 0), (0, 25, 248), (0, 20, 210)],
            "thriller-flash": [(255, 79, 0), A[:3], B[:3], (0, 41, 255)],
            "horizontal-blur": [(221, 116, 182), (210, 153, 247),
                                (202, 149, 248), (78, 100, 253)],
        }
        for preset, samples in cases.items():
            with self.subTest(preset=preset):
                result = self.render(preset, n=41, width=320, height=180)
                for frame, rgb in zip((11, 20, 21, 30), samples):
                    for actual, expected in zip(result[frame], (*rgb, 255)):
                        self.assertLessEqual(abs(actual - expected), 1)

    def test_aperture_and_shutter_native_highlights(self):
        self.assertEqual(self.render("square-blur-ii", width=2, height=2)[4], (0, 0, 0, 0))
        width, height, frames = 128, 96, 41
        image = b"".join(
            bytes((255, 240, 202, 255) if 58 <= x <= 68 and 44 <= y <= 52 else (2, 12, 32, 255))
            for y in range(height) for x in range(width)
        )
        left, right = self.root / "spot-a", self.root / "spot-b"
        left.write_bytes(image * (frames // 2))
        right.write_bytes(image * (frames - frames // 2))
        # Same input on both sides isolates aperture geometry and camera motion from the cut.
        probes = [(12, 68, 48), (20, 68, 48), (20, 71, 48), (20, 65, 37),
                  (21, 71, 48), (21, 64, 40), (21, 70, 54)]
        reference = {
            "glow-zoom": [255, 199, 2, 2, 2, 2, 2],
            "square-blur-ii": [255, 255, 255, 245, 200, 64, 85],
            "vertical-stretch": [181, 3, 3, 255, 2, 2, 8],
            "star-zoom": [253, 255, 154, 2, 138, 50, 123],
        }
        for preset, expected in reference.items():
            with self.subTest(preset=preset):
                out = self.root / f"spot-{preset}.rgba"
                subprocess.run([
                    self.binary, "--preset", preset, "--frames", str(frames),
                    "--width", str(width), "--height", str(height),
                    "--input-a", left, "--input-b", right, "--output", out,
                ], check=True, env=self.env, timeout=20)
                data = out.read_bytes()
                self.assertEqual(len(data), len(image) * frames)
                self.assertEqual(data[:len(image)], image)
                self.assertEqual(data[-len(image):], image)
                for (frame, x, y), red in zip(probes, expected):
                    actual = data[frame * len(image) + (y * width + x) * 4]
                    self.assertLessEqual(abs(actual - red), 2, (frame, x, y))

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_sequence_clock_numeric_order_and_alpha(self):
        name = "seq-test"
        preset = dict(id=name, resourceId="123", packageHash="a" * 32, frames=11,
                      offset=1, mode="straight", cut=.75)
        self.recipe = preset
        folder = self.resource.parent / "xshader" / "resource1" / "texture"
        folder.mkdir(parents=True)
        for i in range(11):
            Image.new("RGBA", (2, 2), (20 * i, 0, 0, 128)).save(folder / f"a{i}.png")
        self.build()
        output = self.render(name)
        self.assertEqual(output[1], (110, 10, 0, 255))
        self.assertEqual(output[6], (180, 10, 0, 255))
        self.assertEqual(output[7], (100, 10, 100, 255))
        preset.update(split=7, offset=0)
        self.build(replace=True)
        split = self.render(name)
        self.assertEqual(split[1][0], 100)
        self.assertEqual(split[2][0], 140)
        preset["split"] = 11
        with self.assertRaises(ValueError):
            self.build(replace=True)
        preset["split"] = 0
        (folder / "a9.png").rename(folder / "a08.png")
        with self.assertRaises(ValueError):
            self.build(replace=True)
        (folder / "a08.png").rename(folder / "a12.png")
        with self.assertRaises(ValueError):
            self.build(replace=True)
        self.assertEqual(self.render(name), split)

    def sprite_pack(self, mode, strips):
        self.recipe = dict(id="seq-sprite", resourceId="123", packageHash="a" * 32,
                           frames=strips[0][1], mode=mode)
        for name, count, pixel in strips:
            root = self.resource.parent.parent / "shutter" if mode == "iris" else self.resource.parent
            folder = root / "seq" / name
            folder.mkdir(parents=True)
            for index in range(count):
                image = Image.new("RGBA", (2, 2))
                image.putdata([pixel(index, y) for y in range(2) for _ in range(2)])
                image.save(folder / f"frame{index}.png")
        self.build(replace=True)
        return self.recipe["id"]

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_sprite_composite_and_matte_clocks(self):
        name = self.sprite_pack("snow", [("snow", 33, lambda i, y: (0, 0, 0, 0))])
        self.assertEqual(self.render(name)[4:6], [A, B])
        name = self.sprite_pack("sweep", [
            ("mask", 29, lambda i, y: (255, 0, 0, 255)),
            ("new1", 29, lambda i, y: (255, 0, 255, 255)),
            ("new2", 29, lambda i, y: (i, 20, 90, 255)),
        ])
        self.assertEqual(self.render(name)[4], (14, 20, 255, 255))
        name = self.sprite_pack("matte-over", [
            ("clipname3", 43, lambda i, y: (0, 0, 0, 255)),
            ("clipname2", 44, lambda i, y: (i, 20, 90, 255)),
        ])
        self.assertEqual(self.render(name)[7], (37, 20, 90, 255))
        name = self.sprite_pack("matte-add", [
            ("_", 44, lambda i, y: (255, 0, 0, 255)),
            ("Untitled", 44, lambda i, y: (i, 30, 10, 255)),
        ])
        self.assertEqual(self.render(name)[4], (21, 50, 210, 255))

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_sprite_optics_section_clocks_and_rotation(self):
        name = self.sprite_pack("blink", [("1", 120, lambda i, y: (i, 0, 0, 255))])
        frames = self.render(name, n=41)
        self.assertEqual([frames[i][0] for i in (1, 20, 23, 30)], [4, 60, 69, 91])
        wide_blink = self.render(name, n=41, width=8, height=3)
        self.assertEqual([wide_blink[20], wide_blink[30]], [A, B])
        name = self.sprite_pack("iris", [("1", 48, lambda i, y: (i, y * 240, 0, 255))])
        wide = self.render(name, n=41, width=4, height=3)
        tall = self.render(name, n=41, width=3, height=4)
        self.assertEqual([wide[i][0] for i in (1, 20, 23, 30)], [1, 23, 27, 36])
        self.assertEqual([wide[20][1], tall[20][1]], [240, 0])

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_sprite_iris_holds_twist_when_blur_ends(self):
        name = self.sprite_pack("iris", [("1", 48, lambda i, y: (0, 0, 0, 0))])
        left, right, out = (self.root / path for path in ("left", "right", "out"))
        stripe = np.zeros((32, 32, 4), dtype=np.uint8)
        stripe[:, 16:, :3] = 255
        stripe[:, :, 3] = 255
        left.write_bytes(stripe.tobytes() * 24)
        right.write_bytes(stripe.tobytes() * 25)
        subprocess.run([
            self.binary, "--preset", name, "--frames", "49", "--width", "32", "--height", "32",
            "--input-a", left, "--input-b", right, "--output", out,
        ], check=True, env=self.env, timeout=20)
        frames = np.fromfile(out, dtype=np.uint8).reshape(49, 32, 32, 4)
        self.assertGreater(frames[8, 16, 15, 0], 0)
        self.assertEqual(frames[34, 16, 15, 0], 0)
        self.assertGreater(frames[47, 23, 15, 0], 0)
        np.testing.assert_array_equal(frames[-1], stripe)

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_sprite_compare_flip_and_short_playback(self):
        name = self.sprite_pack("compare", [
            ("mengban1", 70, lambda i, y: (255 * y, 0, 0, 255)),
            ("guangtiao", 70, lambda i, y: (0, 255, 0, 255 if i > 32 else 0)),
        ])
        self.assertEqual(self.render(name, height=2)[4:6], [A, (0, 255, 0, 255)])
        self.recipe["frames"] = 65
        with self.assertRaises(ValueError):
            self.build(replace=True)

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_sprite_entry_aspects_and_delayed_matte(self):
        name = self.sprite_pack("entry", [
            ("j", 34, lambda i, y: (0, i, 0, 255)),
            ("oa", 34, lambda i, y: (0, 0, i, 255)),
            ("y", 22, lambda i, y: (0, 0, 0, 0)),
            ("z", 22, lambda i, y: (255 if i >= 10 else 0, 0, 0, 255)),
            ("ob", 22, lambda i, y: (0, 0, 0, 0)),
            ("oc", 22, lambda i, y: (255 if i >= 11 else 0, 0, 0, 255)),
        ])
        wide = self.render(name, width=4, height=3)
        tall = self.render(name)
        self.assertEqual(wide[4], (180, 42, 0, 255))
        self.assertEqual(tall[4], (180, 20, 24, 255))
        self.assertEqual(wide[6], B)
        self.assertEqual(tall[6], A)
        (self.resource.parent / "seq" / "oc" / "frame21.png").unlink()
        with self.assertRaises(ValueError):
            self.build(replace=True)

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_sequence_mask_and_matte_polarity(self):
        name = "seq-mask"
        self.recipe = dict(id=name, resourceId="123", packageHash="a" * 32,
                           frames=1, mode="alpha")
        root = self.resource.parent / "xshader" / "resource"
        for folder, color in [("texture", (0, 0, 0, 255)), ("matting_texture", (255, 0, 0, 255)),
                              ("sucai_texture", (0, 0, 0, 0))]:
            (root / folder).mkdir(parents=True)
            Image.new("RGBA", (1, 1), color).save(root / folder / "mask0.png")
        self.build()
        self.assertEqual(self.render(name)[1], B)
        self.recipe["mode"] = "matte"
        self.build(replace=True)
        self.assertEqual(self.render(name)[7], A)

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_sequence_screen_and_mask_alpha(self):
        name = "seq-light"
        self.recipe = dict(id=name, resourceId="123", packageHash="a" * 32,
                           frames=1, mode="screen")
        root = self.resource.parent / "xshader" / "resource"
        for folder, color in [("sucai_texture", (255, 0, 0, 255)), ("matting_texture", (0, 0, 0, 255))]:
            (root / folder).mkdir(parents=True)
            Image.new("RGBA", (1, 1), color).save(root / folder / "frame1.png")
        self.build()
        self.assertEqual(self.render(name)[1], (255, 20, 200, 255))
        Image.new("RGBA", (2, 2)).save(root / "matting_texture" / "frame1.png")
        self.build(replace=True)
        self.probe_failure(name)

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_sequence_light_blends_and_mixed_layer_sizes(self):
        name = "seq-film-test"
        self.recipe = dict(id=name, resourceId="123", packageHash="a" * 32,
                           frames=1, mode="film")
        root = self.resource.parent / "xshader" / "resource1"
        for folder, size, color in [("texture", 4, (150, 0, 0, 255)),
                                    ("screen", 2, (0, 255, 0, 255)),
                                    ("seq16-9", 2, (0, 255, 0, 255))]:
            (root / folder).mkdir(parents=True)
            Image.new("RGBA", (size, size), color).save(root / folder / "frame1.png")
        self.build()
        self.assertEqual(self.render(name)[1], (150, 255, 0, 255))
        for mode, first, midpoint in [
            ("add", (255, 20, 0, 255), (255, 20, 0, 255)),
            ("flare", (180, 255, 0, 255), (0, 255, 200, 255)),
            ("straight-wide", (150, 0, 0, 255), (150, 0, 0, 255)),
        ]:
            with self.subTest(mode=mode):
                self.recipe["mode"] = mode
                self.build(replace=True)
                output = self.render(name)
                self.assertEqual((output[1], output[4]), (first, midpoint))

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_flipped_sequence_only_reverses_covered_rows(self):
        name = "seq-flipped"
        self.recipe = dict(id=name, resourceId="123", packageHash="a" * 32,
                           frames=1, mode="flipped", premultiplied=True)
        folder = self.resource.parent / "xshader" / "resource1" / "texture"
        folder.mkdir(parents=True)
        plate = Image.new("RGBA", (2, 2), (80, 80, 80, 0))
        plate.putpixel((1, 0), (0, 0, 0, 1))
        plate.save(folder / "frame0.png")
        self.build()
        left, right, out = (self.root / f for f in ("left", "right", "result"))
        left.write_bytes(bytes(A) * 2 + bytes(B) * 2)
        right.write_bytes(bytes(B) * 8)
        subprocess.run([
            self.binary, "--preset", name, "--frames", "3", "--width", "2", "--height", "2",
            "--input-a", left, "--input-b", right, "--output", out,
        ], check=True, env=self.env, timeout=20)
        self.assertEqual(out.read_bytes()[16:24], bytes(A) + bytes((0, 20, 199, 255)))

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_shared_texture_tick_keeps_the_authored_source_over_the_base(self):
        self.recipe.update(seconds=2, base="clear", layers=[
            dict(source="A", stop=.875), dict(source="B", start=.875),
            dict(source="image", asset="test", fps=24),
        ])
        for name, version, expected in (
            ("ae-bamboo-leaves", "a6c9af7926ba3f97fade35cf442475c4", A),
            ("ae-flame-burst", "6c223a9f7f1216650392eddb33ea47c1", B),
            ("ae-bamboo-leaves", "b" * 32, B),
        ):
            with self.subTest(name=name, version=version):
                seq = self.root / "123" / version / "AmazingFeature" / "resource" / "seq" / "test"
                seq.mkdir(parents=True)
                Image.new("RGBA", (2, 2)).save(seq / "0.png")
                self.recipe.update(id=name, packageHash=version)
                self.build(replace=True)
                self.assertEqual(self.render(name, n=48)[20:23], [A, expected, B])

    def test_no_implicit_media_or_path_traversal(self):
        for preset in ("ae-unit", "ae-../unit", "ae-", "ae-Uppercase", "seq-../test", "seq-"):
            self.probe_failure(preset)

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_premultiplied_plate_blends_and_soft_alpha(self):
        Image.new("RGBA", (2, 2), (120, 160, 200, 128)).save(self.seq / "one.png")
        cases = [
            (dict(blend="add"), (240, 100, 100, 255)),
            (dict(blend="lighten"), (180, 90, 100, 255)),
            (dict(blend="screen"), (198, 94, 100, 255)),
            (dict(unmultUpper=.8), (152, 90, 100, 255)),
        ]
        for params, expected in cases:
            with self.subTest(params=params):
                self.recipe["layers"] = [dict(source="image", asset="test", **params)]
                self.build(replace=True)
                self.assertEqual(self.render()[4], expected)

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_non_power_of_two_texel_rounding(self):
        plate = Image.new("RGBA", (13, 13), (0, 0, 0, 255))
        plate.putpixel((1, 0), (36, 0, 0, 255))
        plate.putpixel((1, 1), (36, 0, 0, 255))
        plate.save(self.seq / "one.png")
        self.recipe["layers"] = [dict(source="image", asset="test")]
        self.build()
        # 110/256 of 36 is 15.46875, exactly the low-side Q4 tie.
        self.assertEqual(self.render(width=7, height=7)[4], (16, 0, 0, 255))

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_aspect_switch_owns_equal_boundary_and_rotates_after_crop(self):
        plate = Image.new("RGBA", (2, 2), A)
        plate.putpixel((0, 1), (255, 255, 0, 255))
        plate.save(self.seq / "one.png")
        self.recipe["layers"] = [
            dict(source="B", maxAspect=1),
            dict(source="image", asset="test", minAspect=1,
                 variants=[dict(minAspect=1, rotate=90), dict(minAspect=2)]),
        ]
        self.build()
        self.assertEqual(self.render(width=2, height=4)[4], B)
        self.assertEqual(self.render(width=2, height=2)[4], (255, 255, 0, 255))
        # The wide cover crop samples the first column 25% of the way down.
        self.assertEqual(self.render(width=4, height=2)[4], (199, 79, 0, 255))

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_invalid_aspect_branches_are_rejected_at_import(self):
        self.make_alpha_sequence()
        for options in (dict(variants=[dict(minAspect=1, rotate=91)]),
                        dict(variants=[dict(minAspect=1), dict(minAspect=.5)]),
                        dict(minAspect=1, maxAspect=1), dict(blend="unknown"),
                        dict(postScale=0), dict(unmultUpper=2)):
            with self.subTest(options=options), self.assertRaises(ValueError):
                self.recipe["layers"] = [dict(source="image", asset="test", **options)]
                self.build()
        self.recipe["layers"] = [dict(source="image", asset=str(i)) for i in range(5)]
        with self.assertRaisesRegex(ValueError, "active textures"):
            self.build()

    @unittest.skipIf(np is None, "Packed video import requires NumPy")
    def test_full_width_alpha_uses_left_red_channel(self):
        from ae_video import _decoder
        decode = _decoder(8, 2, "full-width")
        for y, u, v, alpha in ((16, 128, 128, 1), (116, 148, 108, 85),
                               (116, 108, 108, 85), (116, 148, 128, 117)):
            with self.subTest(y=y, u=u, v=v):
                data = bytes([y] * 16 + [u, u, 128, 128] + [v, v, 128, 128])
                self.assertTrue((decode(data)[:, :, 3] == alpha).all())

    @unittest.skipIf(np is None, "Packed video import requires NumPy")
    def test_alpha_uses_the_color_of_the_packed_left_half(self):
        from ae_video import _decoder
        data = bytes([116] * 16 + [148, 148, 128, 128] + [108, 108, 128, 128])
        pixels = _decoder(8, 2, True)(data)
        self.assertEqual(int(pixels[0, 0, 3]), 122)

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_sharpen_keeps_fractional_texture_taps(self):
        mask = Image.new("RGBA", (32, 32), (80, 80, 80, 255))
        mask.paste((119, 119, 119, 255), (16, 0, 32, 32))
        mask.save(self.seq / "00.png")
        self.recipe["layers"][0].update(
            matte="luma", filter=dict(kind="sharpen", radius=.1, strength=.1))
        self.build()
        black = np.full((32, 32, 4), (0, 0, 0, 255), np.uint8)
        result = self.render_frames(black, np.full_like(black, 255), n=3)[1]
        # Fractional filtering keeps this low-contrast edge below half a code.
        np.testing.assert_array_equal(result[14, 14:18, 0], [80, 80, 119, 119])

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_keyed_matte_bakes_rgb_before_luma(self):
        Image.new("RGBA", (4, 4), (5, 6, 14, 255)).save(self.seq / "00.png")
        keys = [[0, .19], [.49, .19], [.51, .81], [1, .81]]
        self.recipe["layers"][0].update(
            matte="luma", filter=dict(kind="sharpen", radius=.1, strength=.1, keys=keys))
        self.build()
        frames = self.render(n=5, width=4, height=4, colors=((0, 0, 0, 255), (255, 255, 255, 255)))
        self.assertEqual(frames[1], (2, 2, 2, 255))
        self.assertEqual(frames[3], (160, 160, 160, 255))

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_keyed_matte_and_prism_read_the_composite(self):
        mask = Image.new("RGBA", (256, 8), (0, 0, 0, 255))
        mask.paste((255, 255, 255, 255), (64, 0, 256, 8))
        mask.save(self.seq / "00.png")
        layer = self.recipe["layers"][0]
        layer.update(matte="luma", filter=dict(kind="sharpen", radius=.1, strength=.1, quality=1,
                                              keys=[[.25, 0], [.5, .5], [.75, 1]]))
        self.recipe["layers"].append(dict(source="composite", filter=dict(
            kind="prism", keys=[[.25, 0], [.5, 1], [.75, 0]])))
        path = self.build()
        frames = self.render(width=256, height=8)
        self.assertEqual([frames[2], frames[4], frames[6]], [A, A, B])
        rgba = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(9, 8, 256, 4)
        self.assertTupleEqual(tuple(rgba[4, 3, 128]), B)
        self.assertTrue(np.any((rgba[4, 3, :, 2] > 0) & (rgba[4, 3, :, 2] < 200)))
        self.assertTrue(np.all(rgba[:, :, :, 3] == 255))
        data = path.read_bytes()
        self.assertIn(b"sharpen-quality", data)
        corrupt = data.replace(b"composite prism 0 0 0 0 0 3", b"composite prism 0 0 0 0 0 9")
        self.assertNotEqual(corrupt, data)
        path.write_bytes(corrupt)
        self.probe_failure("ae-unit")

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_feathered_wipe_direction_and_plateaus(self):
        self.make_alpha_sequence()
        self.recipe["layers"][0]["stop"] = 0
        self.recipe["layers"].append(dict(source="B", filter=dict(
            kind="wipe", angle=90, feather=.2, smooth=True, keys=[[.25, 1], [.75, 0]])))
        self.build()
        frames = self.render(width=9, height=3)
        self.assertEqual([frames[2], frames[4], frames[6]], [A, A, B])
        row = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(9, 3, 9, 4)[4, 1]
        self.assertTupleEqual(tuple(row[-1]), B)
        self.assertTrue(90 <= row[4, 2] <= 110)

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_exposure_and_spinning_circle(self):
        self.make_alpha_sequence()
        self.recipe["layers"][0]["stop"] = 0
        layer = dict(source="B", filter=dict(kind="exposure", keys=[[0, 0], [1, 4.4]]))
        self.recipe["layers"].append(layer)
        self.build(replace=True)
        self.assertEqual(self.render()[4], (0, 40, 255, 255))
        layer["filter"] = dict(kind="circle", angle=720, feather=.1, keys=[[0, 0], [1, 1]])
        self.build(replace=True)
        self.assertEqual(self.render(width=13, height=9)[4], A)
        rgba = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(9, 9, 13, 4)
        self.assertTupleEqual(tuple(rgba[4, 4, 6]), B)
        self.assertTrue(np.all(rgba[..., 3] == 255))

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_held_angle_and_blur_on_odd_images(self):
        self.make_alpha_sequence()
        self.recipe["layers"][0]["stop"] = 0
        self.recipe["layers"].extend([
            dict(source="B", filter=dict(kind="wipe", angle=90, feather=.01,
                                         keys=[[0, .5], [1, .5]])),
            dict(source="composite", filter=dict(kind="rotate-hold",
                                                  keys=[[0, 0], [.5, 180], [1, 0]])),
        ])
        self.build(replace=True)
        frames = self.render(width=17, height=7)
        self.assertEqual(frames[1:8], [A] * 3 + [B] * 4)
        self.recipe["layers"][-1]["filter"] = dict(kind="gaussian", keys=[[0, 0], [1, 200]])
        self.build(replace=True)
        self.render(width=101, height=53)
        color = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(9, 53, 101, 4)
        self.assertGreater(color[4, 26, 47, 2], 0)
        self.assertGreater(color[6, 26, 47, 2], color[4, 26, 47, 2])
        self.assertTrue(np.all(color[..., 3] == 255))
        self.assertEqual(self.render(width=1, height=1)[0], A)

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_invalid_layer_filters(self):
        self.make_alpha_sequence()
        self.recipe["layers"][0].update(matte="luma", filter=dict(
            kind="sharpen", radius=.4, strength=.3, quality=1.1))
        with self.assertRaisesRegex(ValueError, "sharpening"):
            self.build()
        self.recipe["layers"][0].pop("filter")
        keys = [[0, 0], [1, 1]]
        for effect in (dict(kind="unknown"),
                       dict(kind="circle", angle=1441, keys=keys),
                       dict(kind="gaussian", keys=[[0, 201], [1, 200]]),
                       dict(kind="rotate-hold", keys=keys, smooth=True),
                       dict(kind="exposure", keys=[[0, -17], [1, 0]]),
                       dict(kind="wipe", feather=0, keys=keys),
                       dict(kind="prism", keys=keys, smooth=2),
                       dict(kind="prism", keys=[[1, 1], [1, 0]]),
                       dict(kind="prism", keys=[[0, float("nan")], [1, 0]]),
                       dict(kind="prism", keys=[[i, 0] for i in range(9)]),
                       dict(kind="sharpen", radius=2, strength=.1)):
            with self.subTest(effect=effect), self.assertRaises(ValueError):
                source = "composite" if effect["kind"] in ("prism", "rotate-hold", "gaussian") else "A"
                self.recipe["layers"][1:] = [dict(source=source, filter=effect)]
                self.build()

    def make_alpha_sequence(self):
        for i, alpha in enumerate([0, 255, 0, 255]):
            Image.new("RGBA", (2, 2), (0, 0, 0, alpha)).save(self.seq / f"{i:02}.png")

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_mask_clock_hold_inversion_and_layer_order(self):
        self.make_alpha_sequence()
        self.build()
        self.assertEqual(self.render()[2::2], [B, A, B, B])
        layer = self.recipe["layers"][0]
        layer["clock"] = "video"
        self.build(replace=True)
        self.assertEqual(self.render()[2::2], [A, B, A, B])
        layer.update(clock="video-last", fps=6)
        self.build(replace=True)
        self.assertEqual(self.render()[4::2], [A, B, B])
        layer.update(clock="video", fps=4)
        layer["matte"] = "inverse-alpha"
        self.recipe["layers"].append(dict(source="B", start=.4, stop=.6))
        self.build(replace=True)
        self.assertEqual(self.render()[2::2], [B, B, B, B])

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_truncation_wrong_identity_and_corrupt_frame(self):
        self.make_alpha_sequence()
        path = self.build()
        original = path.read_bytes()
        for damaged in (original[:-1], original + b"x", original.replace(b"ae-unit", b"ae-void"),
                        original.replace(b"alpha", b"bogus"), original[:-1] + bytes([original[-1] ^ 1])):
            with self.subTest(length=len(damaged)):
                path.write_bytes(damaged)
                self.probe_failure("ae-unit")

    @unittest.skipIf(np is None, "PNG import requires NumPy and Pillow")
    def test_invalid_replacement_preserves_the_previous_archive(self):
        self.make_alpha_sequence()
        path = self.build()
        original = path.read_bytes()
        with self.assertRaises(FileExistsError):
            self.build()
        Image.new("RGBA", (3, 2)).save(self.seq / "04.png")
        with self.assertRaises(ValueError):
            self.build(replace=True)
        for asset in ("../test", "/tmp/test", "path/test"):
            self.recipe["layers"][0]["asset"] = asset
            with self.assertRaises(ValueError):
                self.build(replace=True)
        self.assertEqual(path.read_bytes(), original)

    @unittest.skipUnless(np is not None and shutil.which("ffmpeg") and shutil.which("ffprobe"),
                         "Video import requires FFmpeg, FFprobe, NumPy and Pillow")
    def test_generated_packed_video_and_luma(self):
        from ae_video import decode_video
        video = self.resource / "video" / "plate.mp4"
        video.parent.mkdir()
        subprocess.run([
            "ffmpeg", "-v", "error", "-f", "lavfi", "-i",
            "color=white:s=32x16:r=4,drawbox=x=16:y=0:w=16:h=16:c=red:t=fill",
            "-frames:v", "4", "-c:v", "libx264", "-pix_fmt", "yuv420p", video,
        ], check=True, timeout=20)
        decoded = list(decode_video(video, True))
        self.assertEqual(len(decoded), 4)
        self.assertEqual(decoded[0].shape, (16, 16, 4))
        self.assertGreater(decoded[0][8, 8, 0], 248)
        self.assertLess(decoded[0][8, 8, 2], 5)
        self.recipe["layers"][0].update(asset=video.name, packed=True, matte="luma", clock="video")
        self.build()
        center = self.render(width=16, height=16)[4]
        self.assertTrue(115 < center[0] < 135 and 50 < center[2] < 70)


if __name__ == "__main__":
    unittest.main()
