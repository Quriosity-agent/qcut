"""Read the fixed-seek video clock of an unfragmented MP4 without decoding pixels."""

from dataclasses import dataclass
from pathlib import Path
import struct
from typing import BinaryIO


@dataclass(frozen=True)
class VideoClock:
    frames: int
    milliseconds: float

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


def _sample_count(file: BinaryIO, media: _Box, seconds: float) -> int:
    table = media.child(file, b"minf").child(file, b"stbl").child(file, b"stts")
    entries = table.read(file, 4, 4)
    if entries not in (1, 2):
        raise ValueError("Expected a fixed-rate movie")
    count, interval = table.read(file, 8, 4), table.read(file, 12, 4)
    if entries == 2:
        # A trailing one-tick sample closes some HEVC tracks but is not a playback frame.
        if (table.read(file, 16, 4), table.read(file, 20, 4)) != (1, 1):
            raise ValueError("Unsupported variable-rate movie")
    if not 1 <= count <= 240 or interval == 0:
        raise ValueError("Invalid video sample table")
    mdhd = media.child(file, b"mdhd")
    scale = mdhd.read(file, 12 + mdhd.version(file) * 8, 4)
    if not scale or abs(seconds * scale / interval - count) > .5:
        raise ValueError("Video timing does not describe a complete fixed-rate plate")
    return count


def video_clock(path: Path) -> VideoClock:
    size = path.stat().st_size
    if not path.is_file() or not 0 < size <= 64 * 1024 * 1024:
        raise ValueError("Expected a bounded local movie")
    with path.open("rb") as file:
        movie = _Box(0, size).child(file, b"moov")
        header = movie.child(file, b"mvhd")
        scale = header.read(file, 12 + 8 * header.version(file), 4)
        for track in movie.children(file, b"trak"):
            media = track.child(file, b"mdia")
            handler = media.child(file, b"hdlr")
            if handler.read(file, 8, 4) != int.from_bytes(b"vide", "big"):
                continue
            ticks = _presentation_ticks(file, track)
            if not scale or not ticks:
                raise ValueError("Invalid video track duration")
            # Track time uses the movie timescale. The animation API exposes
            # truncated microseconds as single-precision milliseconds.
            micros = ticks * 1_000_000 // scale
            ms, = struct.unpack(">f", struct.pack(">f", micros / 1000))
            if ms <= 0:
                raise ValueError("Empty video clock")
            clock = VideoClock(_sample_count(file, media, ticks / scale), ms)
            if not 0 < clock.fps <= 240:
                raise ValueError("Invalid video rate")
            return clock
    raise ValueError("Missing video track")
