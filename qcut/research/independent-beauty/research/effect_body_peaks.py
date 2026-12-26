"""Effect skeleton peaks for the full-centroid, 18-channel pose decoder."""
from functools import lru_cache

import numpy as np

from body_skeleton_decode import filter_joint_groups, group_joints_by_limbs, joints_to_xys
from body_skeleton_kernels import _cubic_plan
from effect_body_affinity import candidate_limbs

JOINTS = 18
STRIDE = 4


def _seeds(heat):
    # Signed Q7 samples keep both weighted sums exactly representable.
    center = heat[:, 1:-1]
    keep = (center > 25) & (center >= heat[:, :-2]) & (center >= heat[:, 2:])
    keep[:, :, 1:] &= center[:, :, 1:] >= center[:, :, :-1]
    keep[:, :, :-1] &= center[:, :, :-1] >= center[:, :, 1:]
    channel, y, x = np.nonzero(keep)
    y += 1
    interior = (x > 0) & (x < heat.shape[2] - 1)
    if interior.any():
        c, row, col = (v[interior, None, None] for v in (channel, y, x))
        offsets = np.arange(-1, 2)
        patch = heat[c, row + offsets[:, None], col + offsets]
        total = patch.sum(axis=(1, 2))
        total = np.where(total == 0, 1, total)
        x[interior] = (patch * (col + offsets)).sum(axis=(1, 2)) / total
        y[interior] = (patch * (row + offsets[:, None])).sum(axis=(1, 2)) / total
    return channel, y, x


@lru_cache(maxsize=16)
def _scale_plan(length):
    indices, coefficients = _cubic_plan(length, length * STRIDE)
    return indices.T, coefficients.T[:, :, None]


def _scale_axis(values):
    indices, weights = _scale_plan(len(values))
    work = (values[indices[0]] * weights[0]).astype(np.float32)
    for i in (1, 2, 3):
        work[:] = values[indices[i]] * weights[i] + work
    return work


def _cubic(heat):
    channels, height, width = heat.shape
    x = _scale_axis(heat.transpose(2, 0, 1).reshape(width, -1))
    y = _scale_axis(x.reshape(-1, channels, height).transpose(2, 0, 1).reshape(height, -1))
    return y.reshape(height * STRIDE, width * STRIDE, channels).transpose(2, 0, 1)


def _peaks(heat, seeds):
    channel, y, x = seeds
    ymax, xmax = np.asarray(heat.shape[1:]) - 1
    top, left = (y - 2) * STRIDE, (x - 2) * STRIDE
    side = 4 * STRIDE
    rows = top[:, None, None] + np.arange(side)[:, None]
    cols = left[:, None, None] + np.arange(side)
    cy, cx = rows.clip(1, ymax - 1), cols.clip(0, xmax)
    center = heat[channel[:, None, None], cy, cx]
    keep = (rows >= 1) & (rows < ymax) & (cols >= 0) & (cols <= xmax) & (center > .1)
    keep &= center > heat[channel[:, None, None], cy - 1, cx]
    keep &= center > heat[channel[:, None, None], cy + 1, cx]
    keep[:, :, 1:] &= (center[:, :, 1:] > center[:, :, :-1]) | (cols[:, :, 1:] == 0)
    keep[:, :, :-1] &= (center[:, :, :-1] > center[:, :, 1:]) | (cols[:, :, :-1] == xmax)
    k, dy, dx = np.nonzero(keep)
    return channel[k].tolist(), (top[k] + dy).tolist(), (left[k] + dx).tolist()


def _single(heat, peaks):
    points = [[-1., -1., 0.] for _ in range(JOINTS)]
    for c, y, x in zip(*peaks):
        score = float(heat[c, y, x])
        if score > points[c][2]:
            points[c] = [2 * x + 1, 2 * y + 1, score]
    return [[v for point in points for v in point]]


def _people(heat, peaks, fields):
    channels, ys, xs = peaks
    xy = [[x, y] for x, y in zip(xs, ys)]
    ids = [[] for _ in range(JOINTS)]
    for i, channel in enumerate(channels):
        ids[channel].append(i)
    limbs = candidate_limbs(fields=fields, xy=xy, indices=ids)
    groups, scores = group_joints_by_limbs(limbs, len(xy))
    groups, _ = filter_joint_groups(groups, scores, xy)
    return joints_to_xys(groups, xy, heat, 2)


def decode_joints(*, heatmap, fields=None):
    raw = heatmap[0, :, :, :JOINTS].transpose(2, 0, 1)
    seeds = _seeds(raw)
    if len(seeds[0]) < 3:
        return []
    heat = _cubic(raw.astype(np.float32) / 128)
    peaks = _peaks(heat, seeds)
    if fields is None:
        return _single(heat, peaks)
    return _people(heat, peaks, fields)
