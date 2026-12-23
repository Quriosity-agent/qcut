"""Downsample the filter's bottom-up RGBA8 texture before Q11 network sampling."""
from functools import lru_cache

import numpy as np

from algorithm_frame import resize_rgba, validate_frame
from skin_mask_frontend import segmentation_size


@lru_cache(maxsize=24)
def axis(*, source, target):
    position = (np.arange(target, dtype=np.float32) + .5) / target * source - .5
    lower = np.floor(position).astype(np.int32)
    weight = np.rint((position - lower) * 256).astype(np.int32)
    return lower, np.minimum(lower + 1, source - 1), weight


def blit_rgba(*, frame, size):
    validate_frame(frame=frame, size=size)
    height, width = frame.shape[:2]
    if size[0] > width or size[1] > height:
        raise ValueError("filter blit cannot upscale")
    if (width, height) == size:
        return frame
    x0, x1, wx = axis(source=width, target=size[0])
    y0, y1, wy = axis(source=height, target=size[1])
    wx = wx[None, :, None]
    result = np.empty((size[1], size[0], 4), np.uint8)
    # Same 8-bit interpolation weights and 12-bit texture rounding as soft-glow/blit.cpp.
    for start in range(0, size[1], 64):
        rows = slice(start, start + 64)
        y, z = y0[rows, None], y1[rows, None]
        top = frame[y, x0] * (256 - wx) + frame[y, x1] * wx
        bottom = frame[z, x0] * (256 - wx) + frame[z, x1] * wx
        weight = wy[rows, None, None]
        value = (top * (256 - weight) + bottom * weight + 2048) >> 12
        result[rows] = np.rint((value.astype(np.float32) / 4080).astype(np.float64) * 255).astype(np.uint8)
    return result


def sampled_tensor(*, rgba, size, swing=False):
    # Swing reads top-down camera pixels and uses staged Q11 on both resizes.
    blit = resize_rgba(frame=rgba, size=size) if swing else blit_rgba(frame=rgba[::-1], size=size)
    ratio = min(256, 128 * max(size) // min(size))
    target = (ratio, 128) if size[0] >= size[1] else (128, ratio)
    mask = segmentation_size(width=target[0], height=target[1])
    pixels = resize_rgba(frame=blit, size=mask)
    return pixels[None, :, :, 2::-1].astype(np.int16) - 128
