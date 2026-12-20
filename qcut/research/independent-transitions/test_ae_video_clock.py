"""Synthetic timing tables for native fixed-seek plates."""

from pathlib import Path
import struct
import tempfile
import unittest

from ae_video_clock import video_clock


def box(name, data, *, wide=False):
    if wide:
        return struct.pack(">I4sQ", 1, name, len(data) + 16) + data
    return struct.pack(">I4s", len(data) + 8, name) + data


def movie(samples=46, ticks=1534, scale=1000, *, version=0, tail=(), kind=b"vide",
          edit=None, timescale=15360, interval=512):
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
    audio = box(b"trak", box(b"mdia", box(b"hdlr", bytes(8) + b"soun")))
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

    def test_reject_invalid_timing_and_truncated_boxes(self):
        for data in (movie(scale=0), movie(ticks=0), movie(samples=0), movie(samples=241),
                     movie(ticks=2), movie(edit=600), movie(edit=0), movie()[:-1], movie(kind=b"soun"), movie(tail=[(1, 200)]),
                     movie(tail=[(3, 1)]), movie(version=2), b"\0\0\0\x04moov",
                     box(b"moov", b""), struct.pack(">I4s", 1, b"moov")):
            with self.subTest(length=len(data)), self.assertRaises(ValueError):
                self.parse(data)


if __name__ == "__main__":
    unittest.main()
