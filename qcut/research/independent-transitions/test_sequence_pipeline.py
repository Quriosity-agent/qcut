"""Local sequence decoding, per-orientation mattes and held-frame timing."""

import subprocess
import unittest

from test_ae_media import A, B, MediaFixture, np

CLEAR = (0, 0, 0, 0)
WHITE = (255, 255, 255, 255)


@unittest.skipIf(np is None, "Requires Pillow and NumPy")
class SequencePipelineTests(MediaFixture):
    def create(self, mode, tracks):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode=mode, frames=len(next(iter(tracks.values()))))
        for name, colors in tracks.items():
            folder = self.resource.parent / "seq" / name
            folder.mkdir(parents=True)
            for i, color in enumerate(colors):
                Image.new("RGBA", (3, 2), color).save(folder / f"{name}_{i}.png")

    def test_sweep_filters_three_plates_before_compositing_and_holds_endpoints(self):
        from PIL import Image

        black = (0, 0, 0, 255)
        self.create("sweep", {
            "mask": [black] * 14 + [(255, 0, 0, 255)] * 15,
            "new1": [WHITE] * 21 + [(0, 255, 255, 255)] * 8,
            "new2": [black] * 21 + [(7, 20, 100, 255)] * 8,
        })
        ramp = np.full((2, 3, 4), black, dtype=np.uint8)
        ramp[:, -1] = (1, 3, 5, 255)
        Image.fromarray(ramp).save(self.resource.parent / "seq" / "new2" / "new2_7.png")
        self.build()
        left = np.full((8, 16, 4), black, dtype=np.uint8)
        right = np.full_like(left, (60, 80, 200, 255))
        result = self.render_frames(left, right, preset="seq-unit", n=5)
        np.testing.assert_array_equal(result[0], left)
        np.testing.assert_array_equal(result[-1], right)
        # The red tap is 15/32 of a byte. Filtering rounds it to 1/2 before normalization.
        self.assertEqual(tuple(result[1, 0, 10]), (1, 1, 2, 255))
        self.assertEqual(tuple(result[1, 0, 0]), black)
        np.testing.assert_array_equal(result[2], right)
        self.assertEqual(tuple(result[3, 0, 0]), (7, 100, 255, 255))

    def test_alpha_plate_rounds_half_texel_steps_up_in_both_axes(self):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="alpha", frames=1)
        folder = self.resource.parent / "xshader" / "resource" / "texture"
        folder.mkdir(parents=True)
        plate = np.zeros((3, 3, 4), dtype=np.uint8)
        plate[1, 1, 3] = 255
        Image.fromarray(plate).save(folder / "mask_0.png")
        self.build()
        for w, h in ((256, 144), (144, 256), (256, 256)):
            with self.subTest(w=w, h=h):
                left = np.full((h, w, 4), (0, 0, 0, 255), dtype=np.uint8)
                right = np.full_like(left, 255)
                frames = self.render_frames(left, right, preset="seq-unit", n=3)
                x, y = (43, h // 2 - 1) if w == 256 else (w // 2 - 1, 43)
                # The mask crosses a 1/256-texel tie at 130.5/256.
                self.assertEqual(tuple(frames[1, y, x]), (3, 3, 3, 255))
                self.assertEqual(tuple(frames[1, 0, 0]), (0, 0, 0, 255))
                np.testing.assert_array_equal(frames[0], left)
                np.testing.assert_array_equal(frames[2], right)

    def test_straight_plate_rounds_the_intermediate_before_blending(self):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="straight", frames=1)
        folder = self.resource.parent / "xshader" / "resource1" / "texture"
        folder.mkdir(parents=True)
        plate = np.full((2, 3, 4), 255, dtype=np.uint8)
        plate[:, 0] = 0
        Image.fromarray(plate).save(folder / "image_0.png")
        self.build()
        left = np.full((8, 16, 4), (0, 0, 0, 255), dtype=np.uint8)
        right = np.full_like(left, 255)
        frames = self.render_frames(left, right, preset="seq-unit", n=3)
        np.testing.assert_array_equal(frames[1, 0, 4:8, 0], [30, 71, 131, 209])
        self.assertEqual(tuple(frames[1, 0, 0]), (0, 0, 0, 255))
        self.assertEqual(tuple(frames[1, 0, -1]), WHITE)

    def test_wide_plate_preserves_the_sample_below_a_fractional_texel_tie(self):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode="straight-wide", frames=1)
        folder = self.resource.parent / "xshader" / "resource1" / "texture"
        folder.mkdir(parents=True)
        plate = np.zeros((281, 500, 4), dtype=np.uint8)
        plate[:, 450:] = 255
        Image.fromarray(plate).save(folder / "edge_0.png")
        self.build()
        left = np.full((97, 165, 4), (0, 0, 0, 255), dtype=np.uint8)
        frames = self.render_frames(left, left, preset="seq-unit", n=3)
        # The authored 16:9 aperture gives 115216.495 steps at this column.
        self.assertEqual(tuple(frames[1, 1, 151]), (80, 80, 80, 255))

    def test_additive_plates_filter_sub_byte_taps_before_blending(self):
        from PIL import Image

        black = (0, 0, 0, 255)
        ramp = np.full((2, 3, 4), (1, 1, 1, 255), dtype=np.uint8)
        ramp[:, -1] = (2, 2, 2, 255)
        for mode, mask, light, count, index, width, height, x in (
            ("flow-light", "mask1", "light1", 38, 18, 8, 16, 6),
            ("matte-add", "_", "Untitled", 44, 21, 16, 8, 10),
        ):
            with self.subTest(mode=mode):
                self.create(mode, {mask: [black] * count, light: [black] * count})
                path = self.resource.parent / "seq" / light / f"{light}_{index}.png"
                Image.fromarray(ramp).save(path)
                self.build(replace=True)
                image = np.full((height, width, 4), black, dtype=np.uint8)
                frame = self.render_frames(image, image, preset="seq-unit", n=3)[1]
                self.assertEqual(tuple(frame[0, x]), (2, 2, 2, 255))

    def test_flow_uses_red_not_alpha_and_seeks_against_37_intervals(self):
        self.create("flow-light", {
            "mask1": [WHITE] * 18 + [(0, 255, 0, 255)] * 20,
            "light1": [(i, 3, 0, 255) for i in range(38)],
        })
        self.build()
        for w, h in ((8, 4), (4, 8)):
            self.assertEqual(self.render("seq-unit", n=5, width=w, height=h), [
                A, (189, 23, 0, 255), (18, 23, 200, 255), (27, 23, 200, 255), B,
            ])

    def test_doodle_selects_square_and_rotated_strips(self):
        self.create("doodle-zoom", {
            "1x1_mask": [WHITE] * 51, "1x1_line": [CLEAR] * 50,
            "3x4_mask": [CLEAR] * 51, "3x4_line": [CLEAR] * 25 + [WHITE] * 25,
        })
        self.build()
        for w, h in ((6, 6), (7, 6), (6, 8), (16, 9), (9, 16)):
            with self.subTest(w=w, h=h):
                frames = self.render("seq-unit", n=5, width=w, height=h)
                expected = [B, B, B] if w == h else [A, WHITE, WHITE]
                self.assertEqual(frames[1:-1], expected)

    def test_doodle_requires_spare_mask_frame_and_fixed_timing(self):
        self.create("doodle-zoom", {
            "1x1_mask": [WHITE] * 51, "1x1_line": [CLEAR] * 50,
            "3x4_mask": [CLEAR] * 50, "3x4_line": [CLEAR] * 50,
        })
        with self.assertRaisesRegex(ValueError, "Missing or unexpected"):
            self.build()
        self.recipe["offset"] = 1
        with self.assertRaisesRegex(ValueError, "Invalid sprite timing"):
            self.build()

    def test_paper_cut_holds_last_capture_or_clear_for_short_cut(self):
        self.create("paper-pull", {
            "msk0": [WHITE] * 6, "msk1": [CLEAR] * 6, "src1": [CLEAR] * 6,
        })
        self.build()
        left, right, out = (self.root / name for name in ("a", "b", "out.rgba"))
        for n in (5, 9, 21):
            with self.subTest(n=n):
                stride = 16 * 8
                left.write_bytes(b"".join(bytes((20 * i, 10, 0, 255)) * stride
                                          for i in range(n // 2)))
                right.write_bytes(bytes(B) * ((n - n // 2) * stride))
                out.unlink(missing_ok=True)
                subprocess.run([
                    self.binary, "--preset", "seq-unit", "--frames", str(n),
                    "--width", "16", "--height", "8", "--input-a", left,
                    "--input-b", right, "--output", out,
                ], check=True, env=self.env, timeout=20)
                center = 4 * ((n // 2) * stride + 4 * 16 + 8)
                pixel = tuple(out.read_bytes()[center:center + 4])
                expected = CLEAR if n == 5 else (20 if n == 9 else 40, 10, 0, 255)
                self.assertEqual(pixel, expected)
