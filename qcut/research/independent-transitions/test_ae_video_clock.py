"""Synthetic timing tables for native fixed-seek plates."""

from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import patch

from ae_video_clock import _seek_table, video_clock


def box(name, data, *, wide=False):
    if wide:
        return struct.pack(">I4sQ", 1, name, len(data) + 16) + data
    return struct.pack(">I4s", len(data) + 8, name) + data


def movie(samples=46, ticks=1534, scale=1000, *, version=0, tail=(), kind=b"vide",
          edit=None, timescale=15360, interval=512, audio_ticks=0):
    timestamps = bytes([version]) + bytes(11 + 8 * version)
    mvhd = box(b"mvhd", timestamps + struct.pack(">II", scale, 4000))
    tkhd = box(b"tkhd", timestamps + bytes(8) + ticks.to_bytes(4 + 4 * version, "big"))
    hdlr = box(b"hdlr", bytes(8) + kind)
    table = [(samples, interval), *tail]
    stts = box(b"stts", struct.pack(">II", 0, len(table))
               + b"".join(struct.pack(">II", *entry) for entry in table))
    mdhd = box(b"mdhd", timestamps + struct.pack(">I", timescale))
    mdia = box(b"mdia", mdhd + hdlr + box(b"minf", box(b"stbl", stts)))
    if edit is not None:
        width = 4 + version * 4
        entry = edit.to_bytes(width, "big") + bytes(width) + struct.pack(">I", 65536)
        tkhd += box(b"edts", box(b"elst", bytes([version]) + bytes(3) + struct.pack(">I", 1) + entry))
    audio_header = box(b"tkhd", timestamps + bytes(8) + struct.pack(">I", audio_ticks))
    audio = box(b"trak", audio_header + box(b"mdia", box(b"hdlr", bytes(8) + b"soun"))) if audio_ticks else b""
    return box(b"mdat", bytes(73)) + box(b"moov", mvhd + audio + box(b"trak", tkhd + mdia), wide=True)


class VideoClockTests(unittest.TestCase):
    def parse(self, data):
        with tempfile.TemporaryDirectory() as work:
            path = Path(work) / "timing.mp4"
            path.write_bytes(data)
            return video_clock(path)

    def test_video_track_uses_movie_timescale_and_ignores_audio(self):
        for count, ticks, scale, milliseconds in [
            (46, 1534, 1000, 1534),
            (46, 73600, 48000, 1533.3330078125),
            (38, 114000, 90000, 1266.666015625),
            (60, 180180, 90000, 2002),
            (13, 434, 1000, 434),
        ]:
            for version in (0, 1):
                with self.subTest(count=count, scale=scale, version=version):
                    clock = self.parse(movie(count, ticks, scale, version=version))
                    self.assertEqual(clock.frames, count)
                    self.assertEqual(clock.milliseconds, milliseconds)
                    self.assertEqual(clock.fps, count * 1000 / milliseconds)

    def test_edit_duration_takes_precedence_over_rounded_track_length(self):
        for version in (0, 1):
            clock = self.parse(movie(17, 709, edit=708, timescale=12288, version=version))
            self.assertEqual(clock.milliseconds, 708)
            self.assertEqual(clock.frames, 17)

    def test_one_tick_trailer_is_not_an_extra_frame(self):
        clock = self.parse(movie(59, 1967, tail=[(1, 1)]))
        self.assertEqual(clock.frames, 59)
        self.assertAlmostEqual(clock.fps, 29.9949161159)

    @patch("ae_video_clock.sys.platform", "darwin")
    @patch("ae_video_clock.subprocess.run")
    @patch("ae_video_clock._seek_table", return_value=())
    def test_effective_count_uses_rate_and_full_asset_duration(self, table, run):
        # An audio track can extend playback beyond the video's final sample.
        run.return_value.stdout = '[30, "1515", 1000]'
        clock = self.parse(movie(45, 1500, audio_ticks=1515))
        self.assertEqual((clock.frames, clock.milliseconds), (45, 1515))
        self.assertAlmostEqual(clock.fps, 29.702970297)
        run.return_value.stdout = '[20, "99712", 48000]'
        clock = self.parse(movie(31, 1550, timescale=1000, interval=50, audio_ticks=2077))
        self.assertEqual((clock.frames, clock.milliseconds), (42, 2077.3330078125))

    @patch("ae_video_clock.sys.platform", "darwin")
    @patch("ae_video_clock.subprocess.run")
    @patch("ae_video_clock._seek_table", return_value=())
    def test_uneven_intervals_can_have_fewer_indices_than_samples(self, table, run):
        run.return_value.stdout = '[19.018404, "1550", 1000]'
        data = movie(15, 1550, timescale=1000, interval=20, tail=[(15, 80), (1, 50)])
        clock = self.parse(data)
        self.assertEqual((clock.frames, clock.milliseconds), (29, 1550))
        self.assertAlmostEqual(clock.fps, 29 * 1000 / 1550)
        self.assertFalse(run.call_args.kwargs.get("shell", False))
        self.assertEqual(table.call_args.args[1:], (29, 19.018404))

    @patch("ae_video_clock.subprocess.run")
    def test_restart_includes_exact_tick_boundary(self, run):
        run.return_value.stdout = (
            '{"streams":[{"time_base":"1/1000"}],'
            '"frames":[{"pts":0},{"pts":20},{"pts":110},{"pts":350}]}'
        )
        indices = _seek_table(Path("video plate.mp4"), 9, 20)
        self.assertEqual(indices, (0, 1, 1, 2, 2, 2, 2, 3, 3))

    @patch("ae_video_clock.subprocess.run")
    def test_restart_truncates_frame_duration_before_tick_conversion(self, run):
        run.return_value.stdout = (
            '{"streams":[{"time_base":"1/90000"}],'
            '"frames":[{"pts":0},{"pts":1987},{"pts":3974},{"pts":51661}]}'
        )
        indices = _seek_table(Path("plate.mp4"), 28, 45.294410705566406)
        self.assertEqual(indices[:4], (0, 0, 1, 2))
        self.assertEqual(indices[26:], (2, 3))

    @patch("ae_video_clock.sys.platform", "darwin")
    @patch("ae_video_clock.subprocess.run")
    @patch("ae_video_clock._seek_table", return_value=())
    def test_effective_clock_can_span_multiple_decoder_laps(self, table, run):
        run.return_value.stdout = "[50,1550,1000]"
        data = movie(15, 1550, timescale=1000, interval=20, tail=[(15, 80), (1, 50)])
        clock = self.parse(data)
        self.assertEqual(clock.frames, 78)
        table.assert_called_once()

    @patch("ae_video_clock.subprocess.run")
    def test_single_precision_rounds_before_each_seek_truncation(self, run):
        run.return_value.stdout = (
            '{"streams":[{"time_base":"1/1000"}],'
            '"frames":[{"pts":0},{"pts":20},{"pts":810},{"pts":1050}]}'
        )
        path = Path("plate.mp4")
        self.assertEqual(_seek_table(path, 2, 50)[1], 1)
        self.assertEqual(_seek_table(path, 46, 55.55555725097656)[45], 2)
        self.assertEqual(_seek_table(path, 22, 20)[21], 2)

    @patch("ae_video_clock.subprocess.run")
    def test_reject_missing_or_decreasing_timestamps(self, run):
        for frames in ("", "{}", '{"pts":12},{"pts":1}'):
            run.return_value.stdout = (
                '{"streams":[{"time_base":"1/1000"}],"frames":[' + frames + ']}'
            )
            with self.subTest(frames=frames), self.assertRaises(ValueError):
                _seek_table(Path("video plate.mp4"), 10, 20)

    @patch("ae_video_clock.sys.platform", "darwin")
    @patch("ae_video_clock.subprocess.run")
    def test_malformed_asset_metadata_and_extreme_counts(self, run):
        data = movie(15, 1550, timescale=1000, interval=20, tail=[(15, 80), (1, 50)])
        for output in ("", "[0,1,1]", "[20,10,0]", "[null,10,1]", "[156,1550,1000]"):
            run.return_value.stdout = output
            with self.subTest(output=output), self.assertRaises(ValueError):
                self.parse(data)

    @patch("ae_video_clock.sys.platform", "linux")
    def test_no_nominal_rate_fallback_for_complex_timing(self):
        with self.assertRaisesRegex(ValueError, "AVFoundation"):
            self.parse(movie(10, 700, interval=20, timescale=1000, tail=[(10, 50)]))

    def test_reject_invalid_timing_and_truncated_boxes(self):
        for data in (movie(scale=0), movie(ticks=0), movie(samples=0), movie(samples=241),
                     movie(ticks=2), movie(edit=600), movie(edit=0), movie()[:-1], movie(kind=b"soun"), movie(tail=[(1, 200)]),
                     movie(tail=[(3, 1)]), movie(tail=[(0, 5)]), movie(tail=[(5, 0)]),
                     movie(tail=[(200, 200)]), movie(version=2), b"\0\0\0\x04moov",
                     box(b"moov", b""), struct.pack(">I4s", 1, b"moov")):
            with self.subTest(length=len(data)), self.assertRaises(ValueError):
                self.parse(data)


if __name__ == "__main__":
    unittest.main()
