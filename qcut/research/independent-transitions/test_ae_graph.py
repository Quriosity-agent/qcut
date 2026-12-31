"""Exercise named compositions through the pack compiler and the independent CLI."""

import json
import shutil
import subprocess
import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipUnless(np is not None, "numpy and Pillow required")
class GraphTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")
        self.recipe["graph"] = [dict(id="result", op="blend")]

    def test_gaussian_resize_resolves_half_steps_toward_midgray(self):
        self.recipe["graph"] = [dict(id="blur", op="gaussian-blur", inputs=["A"], amount=.02)]
        self.build()
        # A sub-texel radius isolates both RGBA8 camera passes.
        pixels = np.full((2, 2, 4), (0, 130, 254, 255), np.uint8)
        pixels[:, 1, :3] += 1
        result = self.render_frames(pixels, pixels, n=3)[1]
        self.assertTrue((result == (1, 130, 254, 255)).all())

        ramp = np.full((2, 8, 4), 255, np.uint8)
        ramp[:, :, :3] = np.repeat([0, 2, 128, 130], 2)[None, :, None]
        for image in (ramp, ramp.transpose(1, 0, 2)):
            result = self.render_frames(image, image, n=3)[1]
            line = result[0, :, 0] if image.shape[0] == 2 else result[:, 0, 0]
            np.testing.assert_array_equal(line, [0, 1, 2, 34, 97, 128, 129, 130])
            self.assertTrue((result[:, :, 3] == 255).all())

    def test_catalog_graphs_render_with_generated_media(self):
        from ae_video_clock import VideoClock
        from import_ae_media import CATALOG

        recipes = {r["id"]: r for r in json.loads(CATALOG.read_text()) if "graph" in r}
        required = {"ae-rose-petals", "ae-window-open", "ae-fire-spread", "ae-smoke-dissolve",
                    "ae-wave-refraction", "ae-water-memory", "ae-pixel-interference",
                    "ae-frame-border", "ae-electric-spark", "ae-rainbow-beam",
                    "ae-paper-unfold", "ae-paper-curl", "ae-rectangle-spread"}
        self.assertTrue(required <= recipes.keys())
        texture = np.full((8, 12, 4), (160, 120, 80, 255), np.uint8)
        for name in sorted(required):
            with self.subTest(name=name), \
                    patch("import_ae_media.plate_clock", return_value=VideoClock(1, 1000 / 30)), \
                    patch("import_ae_media.media_frames", return_value=[texture]):
                self.recipe = recipes[name]
                self.build()
                for width, height in [(16, 9), (9, 16), (4, 3), (5, 2)]:
                    frames = self.render(name, n=5, width=width, height=height)
                    self.assertTrue(any(f != A for f in frames[1:-1]))

    def test_rectangle_spread_remaps_both_mask_and_image_sequences(self):
        from import_ae_media import CATALOG

        self.recipe = next(r for r in json.loads(CATALOG.read_text())
                           if r["id"] == "ae-rectangle-spread")
        layers = self.recipe["graph"][0]["layers"]
        self.assertEqual([layer["span"] for layer in layers], [202 / 30] * 4)
        for legacy in (False, True):
            if legacy:
                for layer in layers:
                    layer.pop("span")
            with self.subTest(legacy=legacy):
                self.check_rectangle_clock()

    def check_rectangle_clock(self):
        # A black plate reveals the matte index. Opaque blue reveals the image index.
        for mask in (True, False):
            plates = [np.full((9, 16, 4), (0, 0, 0, i) if mask else (i, 0, 255, 255), np.uint8)
                      for i in range(40)]
            with patch("import_ae_media.media_frames", return_value=plates):
                self.build(replace=True)
            for h, w in ((9, 16), (16, 9)):
                left = np.full((h, w, 4), (0, 0, 0, 255), np.uint8)
                right = np.full_like(left, (255, 0, 0, 255))
                for n, indices, expected in ((42, [31], [30]), (80, [7, 19, 53], [3, 10, 27])):
                    with self.subTest(mask=mask, size=(w, h), frames=n):
                        frames = self.render_frames(left, right, preset=self.recipe["id"], n=n)
                        np.testing.assert_array_equal(frames[indices, h // 2, w // 2, 0], expected)

    def test_shared_matte_and_out_of_order_groups(self):
        self.recipe.update(output="final", graph=[
            dict(id="final", op="blend", inputs=["cut", "B", "white"], matte="inverse-alpha"),
            dict(id="cut", op="blend", inputs=["A", "child", "white"], matte="luma"),
            dict(id="white", op="layers", base="white"),
            dict(id="child", op="layers", inputs=["B", "A"], base="A"),
        ])
        self.build()
        self.assertEqual(self.render(), [A] + [B] * 8)

    def test_keyed_brightness_and_multiply(self):
        self.recipe["graph"] = [
            dict(id="dim", op="brightness", inputs=["B"], amount=[[0, -.1, "hold"], [.5, 0]]),
            dict(id="result", op="blend", mode="multiply", inputs=["dim", "A"],
                 opacity=[[0, 0, "hold"], [.75, 1]]),
        ]
        self.build()
        frames = self.render(width=3, height=5)
        self.assertEqual(frames[3], (0, 16, 180, 255))
        self.assertEqual(frames[4], B)
        self.assertEqual(frames[6], (0, 2, 0, 255))

    def test_reject_bad_brightness_tracks(self):
        for invalid in (1.01, -2, float("nan"), [[0, 0], [0, .25]]):
            self.recipe["graph"] = [dict(id="dim", op="brightness", amount=invalid)]
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                self.build()

    def test_brightness_negative_and_highlight_ranges(self):
        self.recipe["graph"] = [dict(id="lit", op="brightness", amount=[
            [0, -1, "hold"], [.25, -.5, "hold"], [.375, 0, "hold"],
            [.5, .7, "hold"], [.625, .85, "hold"], [.75, 1],
        ])]
        self.build()
        self.assertEqual(self.render()[1:-1], [
            (74, 5, 0, 255), (106, 8, 0, 255), A, (234, 39, 0, 255),
            (243, 48, 0, 255), (249, 55, 0, 255), (249, 55, 0, 255),
        ])

    def test_upright_plate_ignores_hidden_rgb_and_respects_layer_opacity(self):
        plate = np.array([[[111, 77, 55, 0], [0, 50, 0, 128], [200, 0, 0, 255]]], np.uint8)
        cases = [
            (1, [[90, 20, 100, 255], [45, 60, 50, 255], [200, 0, 0, 255]]),
            (.5, [[90, 20, 100, 255], [67, 40, 75, 255], [145, 10, 50, 255]]),
        ]
        for opacity, expected in cases:
            self.recipe["graph"] = [dict(id="card", op="layers", base="A", layers=[
                dict(source="B", fade=[0, 0, .5, .5]),
                dict(source="image", asset="plate", crop="stretch", fade=[0, 0, opacity, opacity]),
            ])]
            with self.subTest(opacity=opacity), patch("import_ae_media.media_frames", return_value=[plate]):
                self.build(replace=True)
                a = np.full_like(plate, A)
                b = np.full_like(plate, B)
                np.testing.assert_array_equal(self.render_frames(a, b, n=3)[1, 0], expected)

    def test_cover_repeats_after_both_positive_and_negative_shifts(self):
        texture = np.zeros((4, 4, 4), np.uint8)
        texture[..., 3] = 255
        texture[..., 0] = np.arange(16).reshape(4, 4)
        layer = dict(source="image", asset="test", crop="cover-repeat",
                     variants=[dict(minAspect=0, shiftX=.25, shiftY=-.25)])
        self.recipe["graph"] = [dict(id="repeat", op="layers", layers=[layer])]
        with patch("import_ae_media.media_frames", return_value=[texture]):
            self.build()
        self.render(width=4, height=4, n=3)
        data = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 4, 4, 4)
        np.testing.assert_array_equal(data[1], np.roll(texture, (1, -1), axis=(0, 1)))

    def split_pixel(self, texels):
        plate = np.array([texels], np.uint8)
        self.recipe["graph"] = [dict(id="sheet", op="layers", layers=[
            dict(source="image", asset="sheet", crop="split"),
        ])]
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build()
        return self.render(width=1, height=1, n=3)[1]

    def test_split_uses_red_mask_after_filtering(self):
        pixel = self.split_pixel([
            [0, 255, 255, 255], [254, 255, 255, 255],
            [240, 20, 120, 255], [0, 20, 80, 255],
        ])
        self.assertEqual(pixel, (60, 10, 50, 127))

    def test_split_rounds_premultiplied_rgb_at_output(self):
        # Values just below half a byte must not inherit the texture rounding bias.
        pixel = self.split_pixel([[127, 0, 0, 255], [1, 3, 255, 255]])
        self.assertEqual(pixel, (0, 1, 127, 127))

    def test_pin_left_projects_both_axes(self):
        gradient = np.zeros((8, 8, 4), np.uint8)
        gradient[..., 3] = 255
        gradient[..., 0] = np.arange(8) * 30
        gradient[..., 1] = gradient[..., 0].T
        self.recipe["graph"] = [
            dict(id="grid", op="layers", layers=[dict(source="image", asset="grid")]),
            dict(id="pin", op="pin-left", inputs=["A", "grid"], top=.5,
                 bottom=[[0, .5, "hold"], [.5, 0]]),
        ]
        with patch("import_ae_media.media_frames", return_value=[gradient]):
            self.build()
        self.render(width=8, height=8, n=5)
        pixels = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, 8, 8, 4)
        self.assertEqual(tuple(pixels[1, 3, 2]), A)
        self.assertEqual(tuple(pixels[1, 3, 5]), (75, 90, 0, 255))
        self.assertEqual(tuple(pixels[2, 3, 5]), (121, 131, 0, 255))

    def test_reject_degenerate_left_pin(self):
        for end in (1, 2, float("nan"), -17):
            self.recipe["graph"] = [dict(id="pin", op="pin-left", bottom=[[0, 0], [.5, end]])]
            with self.subTest(end=end), self.assertRaises(ValueError):
                self.build()


    def test_fit_has_transparent_margins(self):
        texture = np.full((2, 4, 4), B, np.uint8)
        layer = dict(source="image", asset="test", crop="fit")
        self.recipe["graph"] = [dict(id="fit", op="layers", base="A", layers=[layer])]
        with patch("import_ae_media.media_frames", return_value=[texture]):
            self.build()
        self.render(width=4, height=4, n=3)
        data = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 4, 4, 4)
        self.assertTrue((data[1, [0, 3]] == A).all())
        self.assertTrue((data[1, 1:3] == B).all())

    def test_sharpen_preserves_alpha_from_unmult(self):
        texture = np.zeros((256, 256, 4), np.uint8)
        texture[128, 128] = (128, 0, 0, 255)
        layer = dict(source="image", asset="test", unmultUpper=1,
                     filter=dict(kind="sharpen", radius=.05, strength=.2))
        self.recipe["graph"] = [dict(id="sharp", op="layers", base="B", layers=[layer])]
        with patch("import_ae_media.media_frames", return_value=[texture]):
            layer["filter"]["keys"] = [[0, 0], [1, 1]]
            with self.assertRaisesRegex(ValueError, "sharpening"):
                self.build()
            layer["filter"].pop("keys")
            self.build()
        self.render(width=256, height=256, n=3)
        data = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 256, 256, 4)
        self.assertGreater(data[1, 128, 128, 0], 128)
        self.assertEqual(tuple(data[1, 128, 128, 1:]), (10, 100, 255))


    def test_invalid_split_plate_layout(self):
        for settings in (dict(packed=True), dict(source="A", matte="luma")):
            layer = dict(source="image", asset="test", crop="split")
            layer.update(settings)
            self.recipe["graph"] = [dict(id="invalid", op="layers", layers=[layer])]
            with self.subTest(settings=settings), self.assertRaises(ValueError):
                self.build()

    def test_rotated_window_uses_expanded_projection_edges(self):
        self.recipe["graph"] = [dict(id="tilt", op="window",
                                     pose=dict(cx=.4375, cy=.4375, degrees=-90))]
        self.build()
        self.render(width=8, height=8, n=3)
        pixels = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(3, 8, 8, 4)
        self.assertEqual(tuple(pixels[1, 6, 3]), B)
        self.assertEqual(tuple(pixels[1, 7, 3]), A)


    def test_reverse_clock_and_gate(self):
        self.recipe["graph"][0].update(start=.25, stop=.75, origin=.75, rate=-2,
                                       opacity=[[0, 0], [1, 1]])
        self.build()
        frames = self.render(width=1, height=1)
        self.assertEqual(frames[:3], [A, A, B])
        self.assertEqual(frames[4], (90, 20, 100, 255))
        self.assertEqual(frames[6:], [A, A, B])

    def test_card_crop_movement_and_hold(self):
        self.recipe["graph"] = [
            dict(id="left", op="window", pose=dict(right=.5, opacity=[[0, 0, "hold"], [.5, 1]])),
            dict(id="right", op="window", inputs=["left", "B"],
                 pose=dict(left=.5, top=.5, opacity=[[0, 0, [.25, .1, .25, 1]], [1, 1]])),
        ]
        self.build()
        self.render(width=8, height=8)
        data = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(9, 8, 8, 4)
        self.assertTrue((data[3, :4] == A).all())
        self.assertTrue((data[4, :, :4] == B).all())
        self.assertTrue((data[4, :4, 4:] == A).all())
        self.assertTrue((data[4, 4:, 4:, 2] > 100).all())

    def test_rounded_rotating_window_with_zero_area_key(self):
        self.recipe["graph"] = [dict(id="card", op="window", inner=True, pose=dict(
            degrees=[[0, 0], [1, 90]], radius=100, feather=8, width=[[0, 0, "hold"], [.5, .8]],
            height=.8, cx=[[0, 0, "ease"], [1, 1]]))]
        self.build()
        self.render(width=31, height=17)
        data = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(9, 17, 31, 4)
        self.assertTrue((data[3] == A).all())
        self.assertEqual(tuple(data[4, 8, 15]), B)
        self.assertEqual(tuple(data[4, 0, 0]), A)

    def test_recycled_slots_and_animated_glow(self):
        nodes = [dict(id="s0", op="layers", base="A")]
        nodes.extend(dict(id=f"s{i}", op="blend", inputs=[f"s{i-1}", "B"], opacity=0)
                     for i in range(1, 23))
        nodes.append(dict(id="lit", op="glow", inputs=["s22"], quality=.75,
                          exposure=[[0, 0, "hold"], [.5, .8]]))
        self.recipe["graph"] = nodes
        self.build()
        frames = self.render(width=19, height=13)
        self.assertEqual(frames[3], A)
        self.assertGreater(frames[4][0], A[0])

    def test_displace_uses_width_on_both_axes(self):
        self.recipe["graph"] = [
            dict(id="white", op="layers", base="white"),
            dict(id="split", op="window", pose=dict(right=.5, bottom=.5)),
            dict(id="shift", op="displace", inputs=["split", "white"], dx=.25, dy=.25),
        ]
        self.build()
        self.render(width=8, height=16)
        data = np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(9, 16, 8, 4)
        self.assertEqual(tuple(data[4, 9, 5]), B)
        self.assertEqual(tuple(data[4, 10, 5]), A)
        self.assertEqual(tuple(data[4, 9, 6]), A)

    def test_invalid_graphs_leave_no_partial_pack(self):
        seed = self.recipe["graph"][0]
        for graph in (
            [], [seed, seed], [seed, dict(seed, id="unused")],
            [dict(seed, op=[])], [dict(seed, inputs=["result", "A"])],
            [dict(seed, inputs=["missing", "B"])], [dict(seed, matte="luma")],
            [dict(seed, op="layers", layers=42)], [dict(seed, op="wave", mode="bad", inputs=["A"]*3)],
            [dict(seed, op="window", pose={"unsupported": 1})],
            [dict(seed, op="glow", quality=.1)], [dict(seed, rate=float("nan"))],
            [dict(seed, start=.6, stop=.4)], [dict(seed, opacity=[[1, 0], [1, 1]])],
            [dict(seed, opacity=[[0, 0, [.2, .3, 2, 1]], [1, 1]])],
            [dict(seed, id=f"n{i}") for i in range(25)],
        ):
            with self.subTest(graph=graph):
                self.recipe["graph"] = graph
                with self.assertRaises(ValueError):
                    self.build()
                self.assertFalse(list(self.root.glob("*.qcae")))

    def test_refuse_excess_simultaneous_surfaces(self):
        self.recipe["graph"] = [dict(id="end", op="blend")]
        for i in range(5):
            self.recipe["graph"].extend([
                dict(id=f"a{i}", op="layers", base="white"),
                dict(id=f"b{i}", op="blend", inputs=[f"a{i}", "end" if not i else f"b{i-1}"]),
            ])
        with self.assertRaisesRegex(ValueError, "surfaces"):
            self.build()

    def test_host_rechecks_compiled_plan(self):
        path = self.build()
        payload = path.read_bytes()
        for replacement in (b"blend 2 1", b"blend 0 0", b"blend 0 1"):
            bad = payload.replace(b"blend 0 1", replacement)
            if replacement == b"blend 0 0":
                bad = bad.replace(b"normal none", b"normal luma")
            if replacement == b"blend 0 1":
                bad = bad.replace(b"normal none", b"normal nope")
            self.assertNotEqual(payload, bad)
            path.write_bytes(bad)
            self.probe_failure("ae-unit")

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "ffmpeg required")
    def test_bounded_hevc_decode_and_reject_ten_bit(self):
        from ae_video import _dimensions, decode_video
        encoders = subprocess.check_output(["ffmpeg", "-v", "error", "-encoders"], text=True)
        if "libx265" not in encoders:
            self.skipTest("libx265 required")
        movie = self.root / "clip.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=white:s=32x32",
                        "-frames:v", "2", "-c:v", "libx265", "-x265-params", "log-level=error",
                        "-pix_fmt", "yuv420p", movie], check=True, timeout=20)
        frames = list(decode_video(movie, False))
        self.assertEqual(len(frames), 2)
        self.assertEqual(frames[0].shape, (32, 32, 4))
        self.assertTrue((frames[0] >= 254).all())
        with patch("ae_video.subprocess.run") as run:
            run.return_value.stdout = b'{"streams":[{"codec_name":"hevc","pix_fmt":"yuv420p10le"}]}'
            with self.assertRaisesRegex(ValueError, "planar"):
                _dimensions(movie)


if __name__ == "__main__":
    unittest.main()
