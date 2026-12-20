"""Frame-addressed plates through the public pack importer and render host."""

import unittest
from unittest.mock import patch

from ae_video_clock import VideoClock
from test_ae_media import MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class VideoSeekTests(MediaFixture):
    def seek(self, *, samples=8, decoded=8, table=(), **timing):
        layer = dict(source="image", asset="plate.mp4", clock="video", span=1)
        if "seqTime" in timing:
            layer.pop("span")
        layer.update(timing)
        self.recipe["layers"] = [layer]
        plates = [np.full((2, 2, 4), (index, 0, 0, 255), np.uint8)
                  for index in range(decoded)]
        with patch("import_ae_media.plate_clock", return_value=VideoClock(samples, 1000, table)), \
                patch("import_ae_media.media_frames", return_value=plates):
            self.build(replace=True)
        return [rgba[0] for rgba in self.render(n=9)[1:-1]]

    def test_rate_applies_after_half_frame_and_clamps(self):
        self.assertEqual(self.seek(speed=2), [1, 3, 5, 6, 6, 6, 6])
        self.assertEqual(self.seek(speed=2, seqTime=.075), [1] * 7)
        self.assertEqual(self.seek(speed=2, globalSpeed=.25), [0, 0, 0, 1, 1, 2, 2])
        self.assertEqual(self.seek(speed=0, samples=32, decoded=32),
                         self.seek(speed=.1, samples=32, decoded=32))
        self.assertEqual(self.seek(speed=-1), self.seek(speed=.1))
        self.assertEqual(self.seek(speed=12, loop=True), self.seek(speed=10, loop=True))

    def test_velocity_changes_reverse_and_hold(self):
        self.assertEqual(self.seek(globalSpeed=[[0, 1, "hold"], [.5, 2]]),
                         [0, 1, 2, 6, 6, 6, 6])
        self.assertEqual(self.seek(seqTime=[[0, 1], [1, 0]]), [6, 5, 4, 3, 2, 1, 0])
        self.assertEqual(self.seek(seqTime=[[0, .5, "hold"], [.75, .25]]),
                         [3, 3, 3, 3, 3, 1, 1])

    def test_decoder_restart_depends_on_actual_seek(self):
        self.assertEqual(self.seek(speed=2, loop=True), [1, 3, 5, 0, 2, 4, 6])
        self.assertEqual(self.seek(seqTime=[[0, 0], [1, 2]], loop=True),
                         [1, 3, 5, 0, 2, 4, 6])
        for jump, first in [(25, 25), (26, 25)]:
            with self.subTest(jump=jump):
                values = self.seek(samples=40, decoded=40, loop=True, seqTime=[
                    [0, .2, "hold"], [.25, 0, "hold"], [.375, jump / 40, "hold"],
                    [.625, .1, "hold"], [.875, .125],
                ])
                self.assertEqual(values, [7, 0, first, first, 3, 3, 4])

    def test_logical_count_and_decoded_count_are_distinct(self):
        self.assertEqual(self.seek(samples=8, decoded=6), [0, 1, 2, 3, 4, 5, 0])
        self.assertEqual(self.seek(samples=8, decoded=10), [0, 1, 2, 3, 4, 5, 6])
        self.assertEqual(self.seek(samples=8, decoded=4), [0, 1, 2, 3, 0, 0, 1])

    def test_multiple_decoder_laps_before_logical_loop(self):
        table = (0,) * 24
        self.assertEqual(self.seek(samples=24, decoded=5, table=table),
                         [2, 0, 2, 0, 2, 0, 2])
        values = self.seek(samples=24, decoded=5, table=table, seqTime=[
            [0, .125, "hold"], [.25, 0, "hold"], [.375, .25, "hold"],
            [.5, .375, "hold"], [.625, .5, "hold"], [.75, .625, "hold"],
            [.875, .75],
        ])
        self.assertEqual(values, [2, 0, 1, 4, 1, 4, 1])

    def test_reverse_seeks_restart_at_presentation_time(self):
        table = (0, 2, 3, 4, 5, 5, 6, 6)
        self.assertEqual(self.seek(table=table), [0, 1, 2, 3, 4, 5, 6])
        values = self.seek(table=table, seqTime=[
            [0, .75, "hold"], [.25, .25, "hold"], [.5, .375, "hold"],
            [.625, .125, "hold"], [.75, .25, "hold"], [.875, 0],
        ])
        self.assertEqual(values, [5, 3, 3, 4, 2, 3, 0])
        with self.assertRaises(ValueError):
            self.seek(table=table[:-1])

    def test_invalid_plate_time(self):
        for settings in [dict(speed=float("inf")), dict(seqTime=-1), dict(loop="once"),
                         dict(clock="round", speed=2), dict(offset=.1, seqTime=1),
                         dict(asset="folder", globalSpeed=1), dict(clock="video-seek")]:
            with self.subTest(settings=settings), self.assertRaises(ValueError):
                self.seek(**settings)
