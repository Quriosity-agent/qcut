"""Single-subject head segmentation on Lumi's 720-short-side face capture."""
import hashlib
from pathlib import Path

import numpy as np

from alignment_transform import points106
from body_espresso_fixed import softmax
from facefitting_input import fma32
from independent_session_cache import cpu_session


EDGE = 128
MODELS = {
    "model": ("effect-head-v1.onnx", 132003, "318c297a64714dc04e6756b5ed95918e58e3a7a8bc3f0b5cb6fb87ff6c503ebc"),
    "mean": ("effect-head-mean-v1.f32", 848, "3c68979e89af5a444cc3902a8f232b29e9285a024ad696a1dc4ee0268ef54f12"),
}


def _read_model(*, root, key):
    name, size, digest = MODELS[key]
    path = root / name
    if path.is_symlink() or not path.is_file() or path.stat().st_size != size:
        raise ValueError("missing or invalid effect head model")
    with path.open("rb") as stream:
        data = stream.read(size + 1)
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("unrecognized effect head model")
    return data


def head_affine(*, points, mean):
    # Unlike the fitting network the crop divides the sums directly, then
    # rounds the origin before scaling. A last-bit shift can change the nearest texel.
    points106(points=points)
    points106(points=mean)
    origin = points.cumsum(axis=0)[-1] / np.float32(len(points))
    center = mean.cumsum(axis=0)[-1] / np.float32(len(mean))
    source = points - origin
    energy = np.cumsum(source * source)[-1]
    if energy <= np.finfo(np.float32).tiny:
        raise ValueError("degenerate head landmarks")
    dot = cross = np.float32(0)
    for (x, y), (u, v) in zip(source, mean - center):
        cross = fma32(left=x, right=v, addend=cross - y * u)
        dot = fma32(left=y, right=v, addend=dot + x * u)
    a, b = dot / energy, cross / energy
    dx = fma32(left=origin[1], right=b, addend=center[0])
    dx = fma32(left=-origin[0], right=a, addend=dx)
    dy = center[1] - fma32(left=origin[1], right=a, addend=origin[0] * b)
    scale = np.float32(EDGE) / np.float32(3.4)
    matrix = np.array([[a, -b, dx], [b, a, dy]], np.float32) * scale
    matrix[:, 2] += np.float32(1.2) * scale
    if not np.isfinite(matrix).all() or a * a + b * b <= np.finfo(np.float32).tiny:
        raise ValueError("singular head transform")
    return matrix


def head_alpha(*, session, frame, matrix):
    import cv2

    crop = cv2.warpAffine(frame, matrix, (EDGE, EDGE), flags=cv2.INTER_NEAREST)
    bgr = crop[:, :, 2::-1]
    data = np.subtract(bgr, 128, dtype=np.uint8).view(np.int8)[None]
    logits, = session.run(None, {"data": data})
    if logits.shape != (1, EDGE, EDGE, 2) or logits.dtype != np.int8:
        raise ValueError("invalid effect head output")
    probability = softmax(dict(data=logits, type=1, frac=4))["data"]
    mask = (255 * probability[0, :, :, 1]).astype(np.uint8)
    if np.count_nonzero(mask[-1] > 128) >= 10:
        # Feather long hair only when it reaches the crop boundary.
        for row in range(1, 6):
            mask[-row] = mask[-row] * np.float32(row * .166667)
    return mask


class HeadSegment:
    def __init__(self, *, mean, session):
        self.mean = points106(points=mean)
        self.session = session
        self.reset()

    @classmethod
    def load(cls, *, folder):
        root = Path(folder)
        if not root.is_absolute() or root.is_symlink() or not root.is_dir():
            raise ValueError("invalid effect head directory")
        mean = np.frombuffer(_read_model(root=root, key="mean"), "<f4").reshape(106, 2)
        session = cpu_session(data=_read_model(root=root, key="model"), optimize=True)
        return cls(mean=mean, session=session)

    def reset(self):
        self.contour = None
        self.masks = {}

    def update(self, *, frame, points, identifier, peers=()):
        # Captures use one shared motion reference in publication order, but
        # the old alpha belongs to a particular subject, even after promotion.
        matrix, primary = self._sample(frame=frame, points=points, identifier=identifier)
        active = {identifier: primary}
        for peer in peers:
            key = peer["identifier"]
            _, active[key] = self._sample(frame=frame, points=peer["camera_points"], identifier=key)
        self.masks = active
        return matrix, primary

    def _sample(self, *, frame, points, identifier):
        matrix = head_affine(points=points, mean=self.mean)
        homogeneous = np.column_stack((points[:32], np.ones(32)))
        contour = (homogeneous @ matrix.T).astype(np.float32)
        motion = float("inf")
        mask = self.masks.get(identifier)
        if mask is not None:
            motion = float(np.cumsum((contour - self.contour) ** 2)[-1] * np.float32(10))
        if motion >= .15:
            mask = head_alpha(session=self.session, frame=frame, matrix=matrix)
            if motion < 850:
                index = int(motion)
                weight = np.float32(.25 + index * (.0017 - index * .000001))
                # Slow motion gives an exact 1:3 mix. The native byte cast rounds ties up.
                mix = mask * weight + self.masks[identifier] * (np.float32(1) - weight)
                mask = (mix + np.float32(.5)).astype(np.uint8)
        self.contour = contour
        return matrix, mask
