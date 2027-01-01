"""Stream precomposited AE video plates as RGBA8 without a private decoder."""

from __future__ import annotations

from collections.abc import Iterator
import json
from pathlib import Path
import subprocess
from typing import Literal

import numpy as np


_MAX_FRAMES = 240
_MAX_PIXELS = 4096 * 2160
_MAX_BYTES = 64 * 1024 * 1024


def _dimensions(path: Path) -> tuple[int, int]:
    if not path.is_file() or not 0 < path.stat().st_size <= _MAX_BYTES:
        raise ValueError("Expected a bounded local video plate")
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-f", "mov",
         "-select_streams", "v:0", "-show_entries",
         "stream=codec_name,pix_fmt,width,height,nb_frames", "-of", "json", str(path)],
        check=True, capture_output=True, timeout=15,
    )
    tracks = json.loads(result.stdout).get("streams", [])
    if not tracks or tracks[0].get("codec_name") not in ("h264", "hevc") or tracks[0].get("pix_fmt") != "yuv420p":
        raise ValueError("Expected a planar 4:2:0 H.264 or HEVC video plate")
    video = tracks[0]
    width, height = video["width"], video["height"]
    if (not 0 < width <= 4096 or not 0 < height <= 4096 or width % 2 or height % 2
            or width * height > _MAX_PIXELS or int(video.get("nb_frames", 0)) > _MAX_FRAMES):
        raise ValueError("Video dimensions or frame count exceed the plate limits")
    return width, height


def _axis(coords: np.ndarray, size: int):
    # The texture unit rounds bilinear weights to eight fractional bits.
    pos = np.rint(coords.clip(0, size - 1) * 256) / 256
    lo = pos.astype(np.intp)
    return lo, np.minimum(lo + 1, size - 1), (pos - lo).astype(np.float32)


def _sample(plane, axis):
    lo, hi, weight = axis
    left = plane[:, lo].astype(np.float32)
    return left + (plane[:, hi] - left) * weight


def _video_axes(width: int, height: int, *, chroma=False, wave=False):
    # The video texture uses a padded row pitch. Rounding the normalized
    # varying before scaling to that pitch can change the 1/256 texel weight.
    def round_even(value, bits):
        significand, exponent = np.frexp(value)
        return np.ldexp(np.rint(np.ldexp(significand, bits)), exponent - bits)

    def rounded(value):
        significand, exponent = np.frexp(value)
        guard = np.rint(np.ldexp(significand, 29))
        return np.ldexp(np.copysign(np.floor(np.abs(guard) / 4 + .5), guard), exponent - 27)

    # Match RasterGrid's 32-pixel interpolation tiles and triangle origins.
    x = np.arange(width)
    tile = x // 32 * 32
    slope = round_even(round_even(1. / (width * height), 28), 25) * height
    delta = (x - tile + .5) * np.float32(rounded(slope))
    stride = (width + 63) // 64 * 64
    extent = width // 2 if chroma else width
    if chroma:
        stride //= 2

    def axis(origin):
        value = np.float32(origin) + delta
        uv = value.astype(np.float32)
        uv = np.where(uv > value, np.nextafter(uv, np.float32(0)), uv)
        texel = uv * np.float32((extent - 1) / stride) * stride
        return _axis(np.floor(texel * 256 + .5) / 256 - .5, extent)

    forward = axis(rounded(tile * slope))
    distance = rounded((width - tile) * slope)
    if wave or stride != extent:
        # Padded surfaces and the wave pass truncate the right triangle before subtraction.
        fraction, exponent = np.frexp((width - tile) * slope)
        distance = np.ldexp(np.trunc(np.ldexp(fraction, 27)), exponent - 27)
    reverse = axis(1 - distance)
    different = np.flatnonzero(np.logical_or.reduce([a != b for a, b in zip(forward, reverse)]))
    return forward, tuple(a[different] for a in reverse), different


def _wave_luma_axes(width: int, height: int):
    return _video_axes(width, height, wave=True)


def _unorm8(values):
    levels = values.astype(np.float64)
    levels *= 255
    np.rint(levels, out=levels)
    return levels.clip(0, 255, out=levels)


def _wave_green(luma, u, v):
    # A one-level green change can move the wave lookup by several pixels.
    # Apply the matrix in normalized float32, then keep the side of the
    # half-step when scaling back to UNORM8.
    green = (luma / 255 - 16 / 255) * 1.164
    green -= 0.392 * ((u + 127.5) / 255 - 0.5)
    green -= 0.813 * ((v + 127.5) / 255 - 0.5)
    return _unorm8(green)


def _decoder(width: int, height: int, packed: bool | Literal["full-width"], *, wave_map=False, soft_key=False):
    if type(packed) is not bool and packed != "full-width":
        raise ValueError("Unknown packed video sampling mode")
    w = width // 2 if packed else width
    x = np.arange(w)
    u = (x + 0.5) / w
    offset = width - w
    # Packed plates put RGB-derived alpha on the left and premultiplied color on the right.
    # Full-width plates lose one horizontal sample across both halves together.
    # Legacy plates lose one per half. Chroma uses the same phase in its own texels.
    color_phase = .5 * (1 + u) if packed == "full-width" else u
    alpha_phase = .5 * u if packed == "full-width" else u

    def triangle(columns):
        return (np.arange(height)[:, None] + .5) * width >= (width - columns - .5) * height

    soft_key = soft_key and not packed
    precise_luma = (wave_map or soft_key) and not packed
    if precise_luma:
        y_axis, reverse_axis, columns = _video_axes(width, height, wave=not soft_key)
        second_triangle = triangle(columns)
    else:
        y_axis = _axis(x + offset - color_phase, width)
    alpha_axis = _axis(x - alpha_phase, width)
    alpha_uv_x = _axis(x / 2 - 0.25 - alpha_phase, width // 2)
    uv_y = _axis(np.arange(height) / 2 - 0.25, height // 2)

    def filtered(values):
        # The texture unit retains four fractional bits after bilinear filtering.
        return np.floor(values * 16 + .5) / 16

    if soft_key:
        uv_x, uv_reverse, uv_columns = _video_axes(width, height, chroma=True)
        uv_triangle = triangle(uv_columns)
    else:
        uv_x = _axis((x + offset) / 2 - 0.25 - color_phase, width // 2)

    def chroma(plane, axis):
        values = _sample(_sample(plane, axis).T, uv_y).T
        if soft_key and uv_columns.size:
            reverse = _sample(_sample(plane, uv_reverse).T, uv_y).T
            values[:, uv_columns] = np.where(uv_triangle, reverse, values[:, uv_columns])
        return filtered(values) - 127.5

    def decode(data):
        pixels = width * height
        luma = np.frombuffer(data, np.uint8, pixels).reshape(height, width)
        planes = np.frombuffer(data, np.uint8, offset=pixels).reshape(2, height // 2, width // 2)
        sample = _sample(luma, y_axis)
        if precise_luma and columns.size:
            sample[:, columns] = np.where(second_triangle, _sample(luma, reverse_axis), sample[:, columns])
        sample = filtered(sample)
        y = (sample - 16) * 1.164
        u, v = (chroma(plane, uv_x) for plane in planes)
        out = np.empty((height, w, 4), dtype=np.uint8)
        if soft_key:
            # A byte-scale conversion can cross the Sobel threshold after unmult.
            luma_unit = (sample / 255 - 16 / 255) * 1.164
            out[:, :, 0] = _unorm8(luma_unit + 1.596 * ((v + 127.5) / 255 - .5))
            out[:, :, 2] = _unorm8(luma_unit + 2.017 * ((u + 127.5) / 255 - .5))
        else:
            out[:, :, 0] = np.rint(y + 1.596 * v).clip(0, 255)
            out[:, :, 2] = np.rint(y + 2.017 * u).clip(0, 255)
        if precise_luma:
            out[:, :, 1] = _wave_green(sample, u, v)
        else:
            out[:, :, 1] = np.rint(y - 0.392 * u - 0.813 * v).clip(0, 255)
        if packed:
            alpha = (filtered(_sample(luma, alpha_axis)) - 16) * 1.164
            av = chroma(planes[1], alpha_uv_x)
            if packed == "full-width":
                # This layout reads the red channel of the decoded left half.
                alpha += 1.596 * av
            else:
                au = chroma(planes[0], alpha_uv_x)
                alpha += ((2.017 - 0.392) * au + (1.596 - 0.813) * av) / 3
            out[:, :, 3] = np.rint(alpha).clip(0, 255)
        else:
            out[:, :, 3] = 255
        return out

    return decode


def decode_video(
    path: Path, packed: bool | Literal["full-width"], *, wave_map=False, soft_key=False,
) -> Iterator[np.ndarray]:
    path = path.resolve(strict=True)
    width, height = _dimensions(path)
    decode = _decoder(width, height, packed, wave_map=wave_map, soft_key=soft_key)
    stride = width * height * 3 // 2
    cmd = [
        "ffmpeg", "-nostdin", "-v", "error", "-xerror", "-protocol_whitelist", "file",
        "-f", "mov", "-max_pixels", str(_MAX_PIXELS), "-threads", "1",
        "-noautorotate", "-i", str(path), "-map", "0:v:0",
        "-frames:v", str(_MAX_FRAMES + 1), "-fps_mode", "passthrough",
        "-pix_fmt", "yuv420p", "-f", "rawvideo", "pipe:1",
    ]
    with subprocess.Popen(cmd, stdout=subprocess.PIPE) as process:
        count = 0
        try:
            while data := process.stdout.read(stride):
                if len(data) != stride or count >= _MAX_FRAMES:
                    raise ValueError("Truncated or oversized video plate")
                count += 1
                yield decode(data)
            if process.wait(timeout=15):
                raise subprocess.CalledProcessError(process.returncode, cmd)
            if not count:
                raise ValueError("Video plate has no frames")
        finally:
            if process.poll() is None:
                process.kill()
