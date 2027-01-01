"""Check each luminance band and the independent composition clock."""

import unittest
from unittest.mock import patch

from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ConvergenceTests(MediaFixture):
    def plates(self, count=60, *, transparent=False):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="convergence", frames=60,
                           resourceId="123", packageHash="a" * 32)
        root = self.resource.parent
        for key in ("seq/in", "mp4", "image"):
            (root / key).mkdir(parents=True)
        for i in range(60):
            spark = (Image.new("RGBA", (720, 720)) if transparent
                     else Image.new("RGB", (720, 720), (i, 0, 0)))
            spark.save(root / f"seq/in/in_{i:02}.png")
        for key, side in (("filter", 512), ("mask", 500), ("dark", 1080)):
            if key == "filter":
                y, x = np.indices((side, side))
                rgb = np.stack((x % 64, y % 64, 8 * (y // 64) + x // 64), axis=-1)
                image = Image.fromarray(np.rint(rgb * (255 / 63)).astype(np.uint8))
            else:
                image = Image.new("RGB", (side, side))
            image.save(root / f"image/{key}.png")
        for key in ("Dark", "Middle", "Light", "Highlight"):
            (root / f"mp4/offset{key}.mp4").touch()

        def flow(path, packed, *, flow_map):
            self.assertTrue(flow_map)
            self.assertFalse(packed)
            length = count if path.stem == "offsetHighlight" else 60
            yield from [np.full((500, 500, 4), 128, np.uint8)] * length

        with patch("ae_video.decode_video", side_effect=flow) as decoder:
            self.build()
            self.assertEqual(decoder.call_count, 4)
        return flow

    def test_spark_clock_and_endpoints(self):
        self.plates()
        black = (0, 0, 0, 255)
        frames = self.render("seq-unit", n=121, width=11, height=7, colors=(black, black))
        for index in (1, 19, 60, 119):
            level = index // 2
            # Both input layers apply the same spark before the screen blend.
            red = round(level * (2 - level / 255))
            self.assertEqual(frames[index], (red, 0, 0, 255))
        self.assertEqual(self.render("seq-unit", n=5, width=7, height=11,
                                     colors=(black, black))[2], frames[60])

    def test_offset_videos_start_one_plate_tick_behind_sparks(self):
        flow = self.plates()
        source = np.arange(37 * 23 * 4, dtype=np.uint8).reshape(23, 37, 4)
        source[..., 3] = 255
        black = np.full_like(source, (0, 0, 0, 255))

        def render(count):
            return self.render_frames(source, black, preset="seq-unit", n=count)

        def changed_lead(path, packed, *, flow_map):
            frames = flow(path, packed, flow_map=flow_map)
            first = next(frames).copy()
            first[..., 0] = 0
            yield first
            yield from frames

        short = render(24)
        longer = render(30)
        with patch("ae_video.decode_video", side_effect=changed_lead):
            self.build(replace=True)
        # The first visible spark is frame 2 at 1/24, but frame 1 at 33,333 microseconds.
        np.testing.assert_array_equal(short, render(24))
        altered = render(30)
        self.assertFalse(np.array_equal(longer[1], altered[1]))
        np.testing.assert_array_equal(longer[2:], altered[2:])

    def test_outgoing_noise_tracks_the_prior_sample_across_cadences(self):
        self.plates()
        source = np.full((23, 37, 4), (190, 190, 190, 255), dtype=np.uint8)
        black = np.full_like(source, (0, 0, 0, 255))

        def render(count):
            frames = self.render_frames(source, black, preset="seq-unit", n=count)
            return frames[..., :3].astype(np.int16)

        coarse = render(24)
        fine = render(48)
        # 5/24 and 9/48 both follow 1/6. Rounding 5/24 first moves the seed back one microsecond.
        frames = np.array([5, 8])
        shared_seed = np.abs(coarse[frames] - fine[2 * frames - 1])
        shared_progress = np.abs(coarse[frames] - fine[2 * frames])
        self.assertLess(shared_seed.mean(), shared_progress.mean())

    def test_background_uses_incoming_grain_and_independent_clock(self):
        from PIL import Image

        flow = self.plates(transparent=True)
        black = np.zeros((36, 64, 4), np.uint8)
        black[..., 3] = 255
        ramp = black.copy()
        ramp[..., 2] = np.arange(64) * 4
        masked = self.render_frames(black, ramp, preset="seq-unit", n=41)
        path = self.resource.parent / "image/mask.png"
        Image.new("RGB", (500, 500), "white").save(path)

        def rerender():
            with patch("ae_video.decode_video", side_effect=flow):
                self.build(replace=True)
            return self.render_frames(black, ramp, preset="seq-unit", n=41)

        filled = rerender()
        # Tick 23/89 lands strictly between samples 10 and 11.
        np.testing.assert_array_equal(masked[:11], filled[:11])
        self.assertGreater(int(filled[11, ..., 2].sum()), int(masked[11, ..., 2].sum()))
        # This column is outside foreground coverage. Only the warped ramp varies by row.
        self.assertFalse(masked[15, :, 57, 2].any())
        column = filled[15, :, 57, 2]
        self.assertGreater(np.ptp(column), 0)
        self.assertTrue(np.all((column >= 86) & (column <= 99)))

        # Sample 15 uses spark 22. Only its coverage changes, leaving foreground RGB intact.
        spark = self.resource.parent / "seq/in/in_22.png"
        Image.new("RGBA", (720, 720), (0, 0, 0, 128)).save(spark)
        half = rerender()
        np.testing.assert_allclose(half[15, :, 57, 2], column * (127 / 255), atol=1)
        Image.new("RGB", (720, 720), "black").save(spark)
        opaque = rerender()
        np.testing.assert_array_equal(opaque[15], masked[15])
        np.testing.assert_array_equal(opaque[:15], filled[:15])
        np.testing.assert_array_equal(opaque[16:], filled[16:])

    def test_outgoing_grain_uses_cut_cadence(self):
        self.plates()
        width, height = 37, 23
        gradient = np.arange(width * height * 4, dtype=np.uint8).reshape(height, width, 4)
        gradient[..., 3] = 255

        def render(count):
            return self.render_frames(gradient, gradient[:, ::-1], preset="seq-unit", n=count)

        full = render(41)
        np.testing.assert_array_equal(full[:-1], render(40))
        self.assertFalse(np.array_equal(full[6], render(21)[3]))

    def test_displaced_edges_follow_the_individual_band_clocks(self):
        self.plates()
        y, x = np.indices((40, 64))
        source = np.stack((4 * x, 5 * y, 2 * x + y, np.full_like(x, 255)), axis=-1).astype(np.uint8)
        frames = self.render_frames(source, source[:, ::-1], preset="seq-unit", n=25)

        # Opposing ramps distinguish which side owns each moving edge.
        self.assertLess(int(frames[8, 33, 60, 1]), 60)
        self.assertLess(int(frames[12, 24, 26, 1]), 110)
        self.assertGreater(int(frames[14, 21, 0, 0]), 200)

    def test_luminance_band_spread(self):
        self.plates()
        middle = {}
        black = np.full((36, 64, 4), (0, 0, 0, 255), dtype=np.uint8)
        for gray in (48, 110, 190, 230):
            source = np.full_like(black, (gray, gray, gray, 255))
            output = self.render_frames(source, black, preset="seq-unit", n=17)
            # The synthetic sparks affect only red. Green isolates the keyed layers.
            green = output[..., 1]
            self.assertTrue(np.all(output[..., 3] == 255))
            self.assertFalse(green[12:].any())
            peak = int(green[5].max())
            if gray == 48:
                self.assertLessEqual(peak, gray + 1)
            else:
                self.assertGreater(peak, gray + 5)
            middle[gray] = green[8].mean() / gray

        self.assertLess(middle[48], .3)
        self.assertGreater(middle[110], .4)
        self.assertLess(middle[190], .4)
        self.assertGreater(middle[230], .45)

    def test_glow_is_filtered_before_screen(self):
        self.plates()
        # At this height both procedural noise grids land on exact cell boundaries.
        black = np.full((64, 114, 4), (0, 0, 0, 255), dtype=np.uint8)
        bright = np.full_like(black, (245, 245, 245, 255))
        frames = self.render_frames(black, bright, preset="seq-unit", n=24)
        edge = frames[2, 32, :, 1].astype(np.int16)
        # The highlight stays saturated up to the first subpixel rolloff.
        self.assertEqual(edge[6], edge[0])
        self.assertGreater(edge[9], .6 * edge[0])
        self.assertLess(edge[14], .05 * edge[0])
        self.assertTrue(np.all(np.diff(edge) <= 0))

    def test_saved_glow_spreads_beyond_the_light_band(self):
        self.plates()
        black = np.full((64, 114, 4), (0, 0, 0, 255), dtype=np.uint8)
        bars = black.copy()
        bars[:, :57, :3] = 245
        frames = self.render_frames(bars, black, preset="seq-unit", n=12)
        np.testing.assert_array_equal(frames[0], bars)
        strip = frames[1, 32, :, 1]
        self.assertGreater(strip[72], 50)
        self.assertLess(strip[100], 10)
        self.assertTrue(np.all(frames[..., 3] == 255))

    def test_truncated_motion_field(self):
        with self.assertRaisesRegex(ValueError, "Incomplete convergence plate"):
            self.plates(count=59)


if __name__ == "__main__":
    unittest.main()
