"""Motion history for independent lighting effects."""
import ctypes
import math
from pathlib import Path

import cv2
import numpy as np


def _load_level(path):
    if path is None:
        return None
    # Only the app helper directory is supplied by the launcher, never the model root.
    path = Path(path)
    if not path.is_absolute() or path.name != "qcut-effect-flow.dylib" or path.is_symlink():
        raise ValueError("invalid flow helper path")
    if not path.is_file():
        return None
    compute = ctypes.CDLL(str(path)).qcut_effect_dis_level_v1
    compute.argtypes = [ctypes.c_int, ctypes.c_int] + [ctypes.c_void_p] * 7
    compute.restype = ctypes.c_int
    return compute


def _level_count(width, height):
    # The older portrait search uses the width as its motion bound. OpenCV
    # 4.12 selects levels from the longer edge even on narrow portraits.
    width_level = math.floor(math.log2(width / 32) + .5)
    longest = math.floor(math.log2(max(width, height) / 32) + .5)
    shortest = math.floor(math.log2(min(width, height) / 8))
    automatic = min(longest, shortest)
    native = width_level if height > width and width_level >= 2 else automatic
    return native, automatic


def _refinement():
    refine = cv2.VariationalRefinement_create()
    refine.setFixedPointIterations(5)
    refine.setSorIterations(5)
    refine.setAlpha(20)
    refine.setDelta(5)
    refine.setGamma(10)
    refine.setEpsilon(.001)
    return refine


def _pyramid(gray, last):
    height, width = gray.shape
    planes = []
    for level in range(2, last + 1):
        gray = cv2.resize(gray, (width >> level, height >> level), interpolation=cv2.INTER_AREA)
        planes.append(gray)
    return planes


def _matching(*, compute, current, previous, seed, prior):
    height, width = current.shape
    if (current.dtype != np.uint8 or previous.shape != current.shape or previous.dtype != np.uint8
            or not current.flags.c_contiguous or seed is None):
        raise ValueError("invalid flow input")
    for vector in (seed, prior):
        if vector is not None and (vector.shape != (height, width, 2) or vector.dtype != np.float32
                                   or not vector.flags.c_contiguous):
            raise ValueError("invalid flow initialization")
    dx, dy = cv2.spatialGradient(current)
    padded = cv2.copyMakeBorder(previous, 16, 16, 16, 16, cv2.BORDER_REPLICATE)
    output = np.empty_like(seed)
    # All arguments point to arrays owned by this call. The optional prior is read-only.
    success = compute(width, height, current.ctypes.data, padded.ctypes.data, dx.ctypes.data,
                      dy.ctypes.data, seed.ctypes.data, output.ctypes.data,
                      None if prior is None else prior.ctypes.data)
    if not success:
        raise ValueError("invalid flow level")
    return output


class LightingFlow:
    def __init__(self, *, size, normal, flow_path=None):
        self.size = size
        self.normal = normal
        self.prior = None
        self.last, automatic = _level_count(*size)
        self.tiled = self.last != automatic
        self.compute = _load_level(flow_path) if self.tiled else None
        if self.compute is None:
            self.fast = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST)
            self.fast.setVariationalRefinementEpsilon(.001)
        else:
            self.refine = _refinement()

    def _levels(self, current, previous):
        seed = None
        for a, b in zip(reversed(_pyramid(current, self.last)), reversed(_pyramid(previous, self.last))):
            shape = a.shape[::-1]
            if seed is None:
                seed = np.zeros((*a.shape, 2), np.float32)
            else:
                seed = cv2.resize(seed, shape) * 2
            prior = None
            if self.prior is not None:
                prior = cv2.resize(self.prior, shape) * (shape[0] / self.size[0])
            matches = _matching(compute=self.compute, current=a, previous=b, seed=seed, prior=prior)
            seed = self.refine.calc(a, b, matches)
        return cv2.resize(seed, self.size) * 4

    def _compatible(self, current, previous):
        if not self.tiled:
            return self.fast.calc(current, previous, self.prior)

        # Overlap aligned strips so the fallback keeps the native coarse level.
        # Propagation across a seam may still differ from full-frame search.
        step = 8 << self.last
        height = current.shape[0]
        span = 5 * step + height % step
        center = (span - step) // 2
        output = np.empty((*current.shape, 2), np.float32)
        for start in range(0, height - span + 1, step):
            end = start + span
            seed = self.prior[start:end].copy() if self.prior is not None else None
            flow = self.fast.calc(current[start:end], previous[start:end], seed)
            lo = 0 if start == 0 else center
            hi = span if end == height else center + step
            output[start+lo:start+hi] = flow[lo:hi]
        return output

    def calc(self, current, previous):
        if current.shape != self.size[::-1] or previous.shape != current.shape:
            raise ValueError("inconsistent lighting gray planes")
        if self.compute is not None:
            field = self._levels(current, previous)
        else:
            field = self._compatible(current, previous)
        # Normals reuse displacement candidates. Depth retains only the remapped field.
        if self.normal:
            self.prior = field
        return field
