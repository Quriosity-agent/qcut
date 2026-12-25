"""Perspective face-follow pose in the effect camera's right-handed coordinates."""
import hashlib
import io
import math
from pathlib import Path

import numpy as np


CALIBRATION = "effect-face-camera-v1.npz"
_DIGEST = "16f2765c9eeef04d28a180e1aa54cd2d6e5c4d35701f768bb102d59b2b5745da"
# Rows within the 51 interior supports, not indices into a 106-point detection.
_PIVOT = [22, 25, 31, 37]
_TRACK = [*range(10, 19), 22, 25]
_SCALES = np.array([math.pi / 90] * 3 + [0.01, 0.01, 1.0], np.float32)


def load_geometry(*, root: Path):
    from zipfile import BadZipFile, ZipFile

    path = root / CALIBRATION
    if path.is_symlink() or not path.is_file():
        raise ValueError("regular face calibration file required")
    with path.open("rb") as source:
        data = source.read(4097)
    if len(data) > 4096:
        raise ValueError("oversized face calibration")
    try:
        with ZipFile(io.BytesIO(data)) as packet:
            entries = packet.infolist()
            if (len(entries) != 2 or {entry.filename for entry in entries} != {"indices.npy", "xyz.npy"}
                    or any(entry.file_size > 2048 or entry.compress_type for entry in entries)):
                raise ValueError("unexpected face calibration entries")
        with np.load(io.BytesIO(data), allow_pickle=False) as archive:
            indices, xyz = archive["indices"], archive["xyz"]
    except (BadZipFile, EOFError) as error:
        raise ValueError("invalid face calibration archive") from error
    if (indices.shape != (51,) or indices.dtype != "<i4" or xyz.shape != (51, 3) or xyz.dtype != "<f4"
            or hashlib.sha256(indices.tobytes() + xyz.tobytes()).hexdigest() != _DIGEST):
        raise ValueError("unsupported face calibration")
    return indices, xyz


def _angles(*, rotation):
    horizontal = math.hypot(rotation[0, 0], rotation[1, 0])
    if horizontal < 1e-6:
        pitch = math.atan2(-rotation[1, 2], rotation[1, 1])
        roll = 0.0
    else:
        pitch = math.atan2(rotation[2, 1], rotation[2, 2])
        roll = math.atan2(rotation[1, 0], rotation[0, 0])
    yaw = math.atan2(-rotation[2, 0], horizontal)
    return pitch, yaw - math.pi / 360, roll % math.tau + math.pi / 180


def _transform(*, state):
    pitch, yaw, roll, x, y, z = state
    a, b = math.cos(pitch), math.sin(pitch)
    c, d = math.cos(yaw), math.sin(yaw)
    e, f = math.cos(roll), math.sin(roll)
    # Rz Ry Rx, then invert the image Y and camera Z axes for OpenGL.
    return np.array([e*c, e*d*b-f*a, e*d*a+f*b,
                     -f*c, -f*d*b-e*a, -f*d*a+e*b,
                     d, -c*b, -c*a, x, -y, -z], np.float32)


class FaceCamera:
    def __init__(self, *, width, height, indices, xyz):
        if not (1 <= width <= 4096 and 1 <= height <= 4096):
            raise ValueError("invalid face camera dimensions")
        self.indices = indices
        self.xyz = xyz
        self.track_xyz = xyz[_TRACK]
        self.scale = np.float32(720 / width)
        self.camera = np.array([[1280, 0, 360], [0, 1280, 360 * height / width], [0, 0, 1]], np.float64)
        self.reset()

    def reset(self):
        self.previous = np.zeros(6, np.float32)
        self.guess = None
        self.frames = 0

    def _solve(self, *, image):
        import cv2

        if self.guess is None:
            ok, rvec, tvec, _ = cv2.solvePnPRansac(
                self.xyz, image, self.camera, None, iterationsCount=100, reprojectionError=8,
                confidence=0.99, flags=cv2.SOLVEPNP_ITERATIVE)
        else:
            # The second solve seeds the tracker using all 51 supports.
            # Only subsequent frames use the compact nose/eye subset.
            compact = self.frames >= 2
            ok, rvec, tvec = cv2.solvePnP(
                self.track_xyz if compact else self.xyz, image[_TRACK] if compact else image,
                self.camera, None, *self.guess, True, flags=cv2.SOLVEPNP_ITERATIVE)
        if not ok or not np.isfinite(rvec).all() or not np.isfinite(tvec).all():
            return None
        if not 0 < tvec[2, 0] < 1e6 or np.abs(tvec).max() > 1e6:
            return None
        rotation = cv2.Rodrigues(rvec)[0]
        angles = _angles(rotation=rotation)
        tx, ty, tz = tvec.ravel()
        incoming = np.array([*angles, tx + 0.1, ty, tz], np.float32)
        if not np.isfinite(incoming).all():
            return None
        weight = np.exp(-np.sqrt(np.abs(incoming - self.previous) / _SCALES))
        self.previous = weight * self.previous + (1 - weight) * incoming
        self.frames += 1
        self.guess = rvec, tvec
        return _transform(state=self.previous)

    def __call__(self, *, points):
        import cv2

        if points is None:
            self.reset()
            return None
        points = np.asarray(points, dtype=np.float32)
        if points.shape != (106, 2) or not np.isfinite(points).all() or np.abs(points).max() > 1e6:
            raise ValueError("expected 106 finite, bounded pixel pairs")
        image = points[self.indices] * self.scale
        pivot = image[_PIVOT].mean(axis=0)
        image = np.float32((image - pivot).astype(np.float64) * 1.1 + pivot)
        result = None
        if np.linalg.matrix_rank(image - pivot) == 2:
            try:
                result = self._solve(image=image)
            except cv2.error:
                pass
        if result is None:
            self.reset()
        return result


def load_camera(*, root: Path, width, height):
    indices, xyz = load_geometry(root=root)
    return FaceCamera(width=width, height=height, indices=indices, xyz=xyz)
