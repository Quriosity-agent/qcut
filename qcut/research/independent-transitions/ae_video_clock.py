"""Read the effective seek clock of an unfragmented MP4 without decoding pixels."""

from bisect import bisect_right
from dataclasses import dataclass
from fractions import Fraction
import json
import math
from pathlib import Path
import struct
import subprocess
import sys
from typing import BinaryIO


@dataclass(frozen=True)
class VideoClock:
    frames: int
    milliseconds: float
    seek_table: tuple[int, ...] = ()

    @property
    def fps(self) -> float:
        return self.frames * 1000 / self.milliseconds


@dataclass(frozen=True)
class _Box:
    start: int
    end: int

    def read(self, file: BinaryIO, offset: int, size: int) -> int:
        if self.start + offset + size > self.end:
            raise ValueError("Truncated movie metadata")
        file.seek(self.start + offset)
        data = file.read(size)
        if len(data) != size:
            raise ValueError("Truncated movie metadata")
        return int.from_bytes(data, "big")

    def children(self, file: BinaryIO, kind: bytes):
        pos = self.start
        for _ in range(1024):
            if pos == self.end:
                return
            header = self.read(file, pos - self.start, 8)
            length, tag = header >> 32, header & 0xffffffff
            size = 8
            if length == 1:
                length = self.read(file, pos - self.start + 8, 8)
                size = 16
            elif length == 0:
                length = self.end - pos
            if length < size or pos + length > self.end:
                raise ValueError("Invalid movie box size")
            if tag == int.from_bytes(kind, "big"):
                yield _Box(pos + size, pos + length)
            pos += length
        raise ValueError("Too many movie boxes")

    def child(self, file: BinaryIO, kind: bytes):
        box = next(self.children(file, kind), None)
        if box is None:
            raise ValueError(f"Missing movie box {kind!r}")
        return box

    def version(self, file: BinaryIO) -> int:
        value = self.read(file, 0, 1)
        if value > 1:
            raise ValueError("Unsupported movie header")
        return value


def _presentation_ticks(file: BinaryIO, track: _Box) -> int:
    edits = next(track.children(file, b"edts"), None)
    if edits is None:
        head = track.child(file, b"tkhd")
        version = head.version(file)
        return head.read(file, 20 + version * 8, 4 + version * 4)
    # A single edit can differ from tkhd by a tick when the muxer rounds up.
    table = edits.child(file, b"elst")
    width = 4 + table.version(file) * 4
    if (table.read(file, 4, 4) != 1
            or table.read(file, 8 + width, width) >= 1 << (width * 8 - 1)
            or table.read(file, 8 + 2 * width, 4) != 65536):
        raise ValueError("Expected a single unit-rate video edit")
    return table.read(file, 8, width)


# The animation runtime uses the whole asset's duration, including a longer
# audio track, and the video track's nominal rate. VFR presentation timestamps
# need not be evenly spaced, but the seek indices still are.
_ASSET_METADATA = """
ObjC.import("Foundation")
ObjC.import("AVFoundation")
ObjC.import("CoreMedia")
function run(argv) {
    const bundle = $.NSBundle.bundleWithPath("/System/Library/Frameworks/AVFoundation.framework")
    bundle.load
    const url = $.NSURL.fileURLWithPath(argv[0])
    const asset = $.NSClassFromString("AVURLAsset").alloc.initWithURLOptions(url, {})
    const track = asset.tracksWithMediaType("vide").objectAtIndex(0)
    const duration = asset.duration
    return JSON.stringify([track.nominalFrameRate, duration.value, duration.timescale])
}
"""


def _asset_clock(path: Path) -> tuple[int, int, float]:
    if sys.platform != "darwin":
        raise ValueError("Complex video plate timing requires AVFoundation at import")
    try:
        result = subprocess.run(
            ["/usr/bin/osascript", "-l", "JavaScript", "-e", _ASSET_METADATA, str(path.resolve())],
            check=True, capture_output=True, text=True, timeout=15,
        )
        rate, ticks, scale = json.loads(result.stdout)
        ticks, scale = int(ticks), int(scale)
        if ticks <= 0 or scale <= 0 or not math.isfinite(rate) or rate <= 0:
            raise ValueError("Invalid asset timing")
        return math.floor(rate * ticks / scale + .5), ticks * 1_000_000 // scale, rate
    except (OSError, subprocess.SubprocessError, TypeError, OverflowError, ValueError) as exc:
        raise ValueError("Unable to measure the local video plate clock") from exc


def _float32(value: float) -> float:
    return struct.unpack(">f", struct.pack(">f", value))[0]


def _seek_table(path: Path, frames: int, rate: float) -> tuple[int, ...]:
    # A decoder restart seeks in presentation time. Sequential reads instead
    # advance the decode cursor, even if sample durations are unequal.
    try:
        result = subprocess.run(
            ["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-f", "mov",
             "-threads", "1", "-max_pixels", str(4096 * 2160), "-read_intervals", "%+#241",
             "-select_streams", "v:0", "-show_entries", "frame=pts:stream=time_base",
             "-of", "json", str(path.resolve())],
            capture_output=True, text=True, timeout=15, check=True,
        )
        data = json.loads(result.stdout)
        unit = Fraction(data["streams"][0]["time_base"])
        times = [int(item["pts"]) * unit for item in data["frames"]]
        if unit <= 0 or not 1 <= len(times) <= 240 or times != sorted(times):
            raise ValueError("Invalid video plate timestamps")
    except (OSError, subprocess.SubprocessError, KeyError, IndexError, TypeError,
            ArithmeticError, ValueError) as exc:
        raise ValueError("Unable to read video plate presentation timestamps") from exc
    # The decoder truncates each frame interval to microseconds before
    # converting the accumulated time to its 44.1 kHz seek clock.
    interval_us = int(_float32(1_000_000 / rate))
    timescale = 44_100
    table = []
    for index in range(frames):
        seconds = _float32(index * interval_us / 1_000_000)
        ticks = int(_float32(seconds * timescale))
        target = Fraction(ticks, timescale)
        table.append(max(0, bisect_right(times, target) - 1))
    return tuple(table)


def _timing(file: BinaryIO, media: _Box, ticks: int, scale: int) -> tuple[int, bool]:
    samples = media.child(file, b"minf").child(file, b"stbl")
    table = samples.child(file, b"stts")
    entries = table.read(file, 4, 4)
    if not 1 <= entries <= 240:
        raise ValueError("Invalid video timing entries")
    durations = [(table.read(file, 8 + i * 8, 4), table.read(file, 12 + i * 8, 4))
                 for i in range(entries)]
    count = sum(n for n, _ in durations)
    if count > 240 or any(not n or not delta for n, delta in durations):
        raise ValueError("Invalid video sample table")
    sizes = next(samples.children(file, b"stsz"), None)
    if sizes is not None and sizes.read(file, 8, 4) != count:
        raise ValueError("Inconsistent video sample count")
    mdhd = media.child(file, b"mdhd")
    version = mdhd.version(file)
    timebase = mdhd.read(file, 12 + version * 8, 4)
    if not timebase:
        raise ValueError("Invalid video timescale")
    if entries == 2 and durations[1] == (1, 1):
        # HEVC plates may include a closing sample with just one media tick.
        # A short H.264 sample can instead be a genuine frame.
        description = next(samples.children(file, b"stsd"), None)
        if description is None or description.read(file, 12, 4) in (
                int.from_bytes(b"hvc1", "big"), int.from_bytes(b"hev1", "big")):
            durations.pop()
            count -= 1
    if len(durations) > 1:
        return count, True
    interval = durations[0][1]
    if abs(ticks * timebase / (scale * interval) - count) > .5:
        raise ValueError("Video timing does not describe a complete plate")
    if next(samples.children(file, b"ctts"), None) is not None:
        # A reordered track's media duration can include an extra display
        # interval. The nominal frame count can differ from the decoded count.
        duration = mdhd.read(file, 16 + version * 8, 4 + version * 4)
        if abs(duration * scale - ticks * timebase) > timebase:
            return count, True
    return count, False


def video_clock(path: Path) -> VideoClock:
    size = path.stat().st_size
    if not path.is_file() or not 0 < size <= 64 * 1024 * 1024:
        raise ValueError("Expected a bounded local movie")
    with path.open("rb") as file:
        movie = _Box(0, size).child(file, b"moov")
        if next(movie.children(file, b"mvex"), None) is not None:
            raise ValueError("Fragmented video plates are unsupported")
        header = movie.child(file, b"mvhd")
        scale = header.read(file, 12 + 8 * header.version(file), 4)
        tracks = list(movie.children(file, b"trak"))
        for track in tracks:
            media = track.child(file, b"mdia")
            handler = media.child(file, b"hdlr")
            if handler.read(file, 8, 4) != int.from_bytes(b"vide", "big"):
                continue
            ticks = _presentation_ticks(file, track)
            if not scale or not ticks:
                raise ValueError("Invalid video track duration")
            count, variable = _timing(file, media, ticks, scale)
            has_other_tracks = any(next(t.children(file, b"tkhd"), None)
                                   for t in tracks if t != track)
            rate = None
            if variable or has_other_tracks:
                frames, micros, rate = _asset_clock(path)
            else:
                frames, micros = count, ticks * 1_000_000 // scale
            # The animation API exposes truncated microseconds as float milliseconds.
            ms = _float32(micros / 1000)
            if not 1 <= frames <= 240 or ms <= 0:
                raise ValueError("Invalid effective video frame count or duration")
            clock = VideoClock(frames, ms)
            if not 0 < clock.fps <= 240:
                raise ValueError("Invalid video rate")
            if rate is not None:
                return VideoClock(frames, ms, _seek_table(path, frames, rate))
            return clock
    raise ValueError("Missing video track")
