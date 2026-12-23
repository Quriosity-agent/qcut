"""Bidirectional DIS tracking for the portrait matte probability plane."""

import cv2
import numpy as np

from filter_skin_sequence import filter_flow


def _motion(*, flow, gray, previous_gray):
    backward = filter_flow(flow=flow, gray=gray, previous=previous_gray)
    forward = filter_flow(flow=flow, gray=previous_gray, previous=gray)
    return (backward - forward) * np.float32(.5)


def _weight(*, displacement):
    # The component threshold gates the energy only. The warp uses the full field.
    active = np.where(np.abs(displacement) > .1, displacement, 0)
    x, y = active[..., 0], active[..., 1].astype(np.float64)
    energy = (x * x + y * y).astype(np.float32)
    local = cv2.GaussianBlur(energy, (11, 11), 5, borderType=cv2.BORDER_REFLECT_101)
    return np.minimum(.9, 1 - .8 * np.exp(-5 * local))


def _warp(*, previous, displacement):
    y, x = np.indices(previous.shape, dtype=np.float32)
    row = (y + .5 + displacement[..., 1]).astype(np.int32)
    column = (x + .5 + displacement[..., 0]).astype(np.int32)
    height, width = previous.shape
    return previous[row.clip(0, height - 1), column.clip(0, width - 1)]


def smooth(*, raw, previous, gray, previous_gray, flow, force_refresh=False):
    """Track one frame, reusing the last probabilities on repeated render passes."""
    if (gray.ndim != 2 or gray.shape != previous_gray.shape or raw.shape != gray.shape
            or previous.shape != raw.shape or gray.dtype != np.uint8
            or previous_gray.dtype != np.uint8 or not np.isfinite(raw).all()
            or not np.isfinite(previous).all()):
        raise ValueError("expected matching portrait planes and uint8 gray frames")
    if not force_refresh and np.array_equal(gray, previous_gray):
        return previous
    displacement = _motion(flow=flow, gray=gray, previous_gray=previous_gray)
    if not force_refresh:
        movement = np.abs(displacement)
        total = np.add.accumulate(np.where(movement > .1, movement, 0).ravel())[-1]
        if total < np.float32(.01) * np.float32(raw.size):
            return _warp(previous=previous, displacement=displacement)
    # Drop history if the change is at least the mass of the current foreground.
    if np.abs(raw - previous).sum() >= raw.sum():
        return raw
    warped = _warp(previous=previous, displacement=displacement)
    weight = _weight(displacement=displacement)
    return (warped + weight.astype(np.float64) * (raw - warped)).astype(np.float32)
