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


def _seed_subsets():
    # Same five-point sample order as the effect's OpenCV RANSAC, without
    # perturbing any other consumer of cv2's process-global random state.
    state = (1 << 64) - 1
    for _ in range(100):
        subset = []
        while len(subset) < 5:
            state = (state & 0xffffffff) * 4164903690 + (state >> 32)
            index = (state & 0xffffffff) % 51
            if index not in subset:
                subset.append(index)
        yield subset


_SUBSETS = tuple(_seed_subsets())


def _acquire(*, xyz, image, camera, solve=None):
    import cv2

    # The effect retains the winning hypothesis. solvePnPRansac returns a
    # second pose optimized over all inliers, visibly shifting acquisition.
    xyz = xyz.astype(np.float64)
    image = image.astype(np.float64)
    best = None
    best_count = 5
    limit = len(_SUBSETS)
    for trial, sample in enumerate(_SUBSETS):
        if trial >= limit:
            break
        if solve is not None:
            pose = solve(xyz=xyz[sample], image=image[sample], camera=camera)
            if pose is None:
                continue
            rotation, translation = pose
        else:
            ok, rotation, translation = cv2.solvePnP(
                xyz[sample], image[sample], camera, None, flags=cv2.SOLVEPNP_EPNP)
            if not ok:
                continue
        projected, _ = cv2.projectPoints(xyz, rotation, translation, camera, None)
        delta = projected.reshape(-1, 2) - image
        count = np.count_nonzero(np.sum(delta * delta, axis=1) <= 8**2)
        if count <= best_count:
            continue
        best_count = count
        best = rotation, translation
        if count == len(xyz):
            break
        miss = 1 - (count / len(xyz))**5
        limit = min(limit, round(math.log(0.01) / math.log(miss)))
    return best


class FaceCamera:
    def __init__(self, *, width, height, indices, xyz, solve=None, scene=None):
        self.solve = solve
        if not (1 <= width <= 4096 and 1 <= height <= 4096):
            raise ValueError("invalid face camera dimensions")
        if scene not in (None, "sprite", "vertical", "avatar-compact"):
            raise ValueError("invalid face camera projection")
        self.stateless = scene == "avatar-compact"
        if scene and not self.stateless:
            # The larger rig quantizes supports before the pose solve. Scaling
            # the smoothed translation afterwards changes both acquisition and loss.
            xyz = np.trunc(xyz * np.float32(3.5) * 10000) / 10000
        self.indices = indices
        self.xyz = xyz
        self.track_xyz = xyz[_TRACK]
        self.scale = np.float32(720 / width)
        center_y = 360 * height / width
        fx = fy = 1280
        if scene == "vertical":
            # Scale each GL projection axis separately. A one-ULP difference
            # in the horizontal focal length can select a different seed.
            y = np.float32(1) / np.float32(math.tan(math.pi / 6))
            x = y / np.float32(width / height)
            fx, fy = x * np.float32(360), y * np.float32(center_y)
        self.camera = np.array([[fx, 0, 360], [0, fy, center_y], [0, 0, 1]], np.float64)
        self.reset()

    def reset(self):
        self.previous = np.zeros(6, np.float32)
        self.guess = None
        self.frames = 0

    def _solve(self, *, image, snap=False):
        import cv2

        if self.stateless:
            # The compact avatar solves the eleven supports from a zero pose every frame.
            self.guess = (np.zeros((3, 1), np.float64), np.zeros((3, 1), np.float64))
        if self.guess is None:
            seed = _acquire(xyz=self.xyz, image=image, camera=self.camera, solve=self.solve)
            if seed is None:
                return None
            rvec, tvec = seed
        else:
            # The second solve seeds the tracker using all 51 supports.
            # Only subsequent frames use the compact nose/eye subset.
            compact = self.stateless or self.frames >= 2
            ok, rvec, tvec = cv2.solvePnP(
                self.track_xyz if compact else self.xyz, image[_TRACK] if compact else image,
                self.camera, None, *self.guess, True, flags=cv2.SOLVEPNP_ITERATIVE)
            if not ok:
                return None
        if not np.isfinite(rvec).all() or not np.isfinite(tvec).all():
            return None
        if not 0 < tvec[2, 0] < 1e6 or np.abs(tvec).max() > 1e6:
            return None
        rotation = cv2.Rodrigues(rvec)[0]
        angles = _angles(rotation=rotation)
        tx, ty, tz = tvec.ravel()
        incoming = np.array([*angles, tx + 0.1, ty, tz], np.float32)
        if not np.isfinite(incoming).all():
            return None
        if snap or self.stateless:
            self.previous = incoming
        else:
            weight = np.exp(-np.sqrt(np.abs(incoming - self.previous) / _SCALES))
            self.previous = weight * self.previous + (1 - weight) * incoming
        self.frames += 1
        self.guess = rvec, tvec
        return _transform(state=self.previous)

    def __call__(self, *, points, algorithm_size=None, snap=False):
        if points is None:
            self.reset()
            return None
        import cv2

        points = np.asarray(points, dtype=np.float32)
        if points.shape != (106, 2) or not np.isfinite(points).all() or np.abs(points).max() > 1e6:
            raise ValueError("expected 106 finite, bounded pixel pairs")
        image = points[self.indices]
        if algorithm_size is None:
            image = image * self.scale
        else:
            # The reciprocal and bottom-up Y conversion round before projection.
            # A single ULP can select a different five-point pose.
            size = np.asarray(algorithm_size, np.float32)
            if size.shape != (2,) or not np.isfinite(size).all() or np.min(size) < 1 or np.max(size) > 4096:
                raise ValueError("invalid face algorithm dimensions")
            image[:, 1] = size[1] - image[:, 1]
            image *= np.float32(1) / size
            image[:, 1] = 1 - image[:, 1]
            image *= np.float32([720, 2 * self.camera[1, 2]])
        pivot = image[_PIVOT].mean(axis=0)
        image = np.float32((image - pivot).astype(np.float64) * 1.1 + pivot)
        result = None
        if np.linalg.matrix_rank(image - pivot) == 2:
            try:
                result = self._solve(image=image, snap=snap)
            except cv2.error:
                pass
        if result is None:
            self.reset()
        return result


def load_camera(*, root: Path, width, height, solve=None, scene=None):
    indices, xyz = load_geometry(root=root)
    return FaceCamera(width=width, height=height, indices=indices, xyz=xyz, solve=solve, scene=scene)
