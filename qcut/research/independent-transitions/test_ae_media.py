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


class HostTests(unittest.TestCase):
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

    def probe_failure(self, name):
        result = subprocess.run([self.binary, "--check-presets", name], env=self.env,
                                text=True, capture_output=True, timeout=5)
        self.assertEqual(result.returncode, 1)
        self.assertTrue(result.stderr.strip())

    def render(self, preset="ae-unit", n=9, width=3, height=5):
        left, right, out = (self.root / name for name in ("a", "b", preset + ".rgba"))
        stride = width * height
        left.write_bytes(bytes(A) * (n // 2 * stride))
        right.write_bytes(bytes(B) * ((n - n // 2) * stride))
        out.unlink(missing_ok=True)
        subprocess.run([
            self.binary, "--preset", preset, "--frames", str(n), "--width", str(width),
            "--height", str(height), "--input-a", left, "--input-b", right, "--output", out,
        ], check=True, env=self.env, timeout=20)
        pixels = out.read_bytes()
        self.assertEqual(len(pixels), 4 * stride * n)
        self.assertEqual(pixels[:4 * stride], bytes(A) * stride)
        self.assertEqual(pixels[-4 * stride:], bytes(B) * stride)
        return [tuple(pixels[i:i + 4]) for i in range(0, len(pixels), stride * 4)]

    def test_directional_native_plateaus_and_center_hold(self):
        cases = {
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

    def test_no_implicit_media_or_path_traversal(self):
        for preset in ("ae-unit", "ae-../unit", "ae-", "ae-Uppercase"):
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
    def test_alpha_uses_the_color_of_the_packed_left_half(self):
        from ae_video import _decoder
        data = bytes([116] * 16 + [148, 148, 128, 128] + [108, 108, 128, 128])
        pixels = _decoder(8, 2, True)(data)
        self.assertEqual(int(pixels[0, 0, 3]), 122)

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
