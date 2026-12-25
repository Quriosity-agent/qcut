"""A five-point effect pose candidate in the original null-space basis."""
import ctypes
import math
from pathlib import Path

import numpy as np


_PAIRS = np.triu_indices(4, 1)
_TERMS = np.tril_indices(4)
_FACTORS = 1 + (_TERMS[0] != _TERMS[1])


def _least_squares(matrix, target):
    import cv2

    ok, result = cv2.solve(matrix, target, flags=cv2.DECOMP_SVD)
    if not ok:
        raise ArithmeticError("singular EPnP constraints")
    return result.ravel()


def _estimates(system, target):
    # The three seeds solve different subsets of the ten beta products.
    matrix = system[:, _TERMS[0], _TERMS[1]] * _FACTORS
    first = _least_squares(matrix[:, [0, 1, 3, 6]], target)
    scale = math.sqrt(abs(first[0]))
    if scale:
        first[1:] /= math.copysign(scale, first[0])
        first[0] = scale
        yield first
    for count in (3, 5):
        products = _least_squares(matrix[:, :count], target)
        beta = np.zeros(4, np.float64)
        beta[0] = math.copysign(math.sqrt(abs(products[0])), products[1])
        if products[0] * products[2] > 0:
            beta[1] = math.sqrt(abs(products[2]))
        if count == 5:
            if not beta[0]:
                continue
            beta[2] = products[3] / beta[0]
        yield beta


def _fit(*, xyz, image, camera, controls, alpha, basis):
    import cv2

    left, right = _PAIRS
    target = np.sum((controls[left] - controls[right]) ** 2, axis=1)
    modes = basis.reshape(4, 4, 3)
    delta = modes[:, left] - modes[:, right]
    system = np.einsum("ijk,ljk->jil", delta, delta)
    center = xyz.mean(axis=0)
    centered = xyz - center
    best, minimum = None, math.inf
    for beta in _estimates(system, target):
        for _ in range(5):
            derivative = system @ beta
            beta += _least_squares(2 * derivative, target - derivative @ beta)
        projected = alpha @ (beta @ basis).reshape(4, 3)
        if projected[0, 2] < 0:
            projected *= -1
        origin = projected.mean(axis=0)
        _, u, vt = cv2.SVDecomp((projected - origin).T @ centered)
        rotation = u @ vt
        if np.linalg.det(rotation) < 0:
            rotation[2] *= -1
        translation = origin - rotation @ center
        pixel = (xyz @ rotation.T + translation) @ camera.T
        if np.any(np.abs(pixel[:, 2]) < 1e-12):
            continue
        residual = pixel[:, :2] / pixel[:, 2:] - image
        error = np.linalg.norm(residual, axis=1).sum()
        if error < minimum:
            minimum = error
            best = rotation, translation
    if best is None:
        return None
    rotation, translation = best
    return cv2.Rodrigues(rotation)[0], translation.reshape(3, 1)


def load_solver(*, path: Path):
    """Bind only the application-built library, outside downloaded model roots."""
    if not path.is_absolute() or path.is_symlink() or not path.is_file():
        raise ValueError("regular application EPnP library required")
    compute = ctypes.CDLL(str(path)).qcut_effect_face_epnp_basis
    compute.restype = ctypes.c_int
    compute.argtypes = [ctypes.c_void_p] * 6

    def solve(*, xyz, image, camera):
        inputs = (xyz, image, camera)
        for value, shape in zip(inputs, ((5, 3), (5, 2), (3, 3)), strict=True):
            if (not isinstance(value, np.ndarray) or value.shape != shape or value.dtype != np.float64
                    or not value.flags.c_contiguous or not np.isfinite(value).all()):
                raise ValueError("expected bounded float64 EPnP inputs")
        controls = np.empty((4, 3), np.float64)
        alpha = np.empty((5, 4), np.float64)
        basis = np.empty((4, 12), np.float64)
        if not compute(*(a.ctypes.data for a in (*inputs, controls, alpha, basis))):
            return None
        try:
            with np.errstate(invalid="raise", over="raise", divide="raise"):
                return _fit(xyz=xyz, image=image, camera=camera, controls=controls, alpha=alpha, basis=basis)
        except ArithmeticError:
            return None

    return solve
