"""NH portrait crop and four-channel style transfer for the pearl expression."""
import hashlib
from pathlib import Path

import numpy as np

from effect_head import EDGE, _read_model, head_affine
from effect_style_session import StyleSession


SIDE = 512
F = np.float32
MODEL = "effect-baoman-v1.onnx"
SHA256 = "c7381605f8c6d5e6cc571cddf9a46b98c1f7f67ab2682c5fb47d4a4b857cda1d"


def style_affine(*, points, mean, margin=.4, offset=30):
    # The head and portrait crops share a normalized 106-point target.
    matrix = head_affine(points=points, mean=mean)
    ratio = F(3.4 / (1 + 2 * margin))
    matrix *= F(SIDE / EDGE) * ratio
    matrix[:, 2] += F(SIDE / 2) * (1 - ratio)
    matrix[1, 2] += offset
    return matrix


def load_style(*, folder, name, size, digest):
    root = Path(folder)
    path = root / name
    if (not root.is_absolute() or root.is_symlink() or not root.is_dir() or path.is_symlink()
            or not path.is_file() or path.stat().st_size != size):
        raise ValueError("invalid managed portrait model")
    with path.open("rb") as stream:
        data = stream.read(size + 1)
    if len(data) != size or hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("portrait model integrity mismatch")
    return StyleSession(data=data, aged=name == "effect-aged-v1.onnx")


def portrait_texture(*, result, channels=4, gain=1):
    if result.shape != (1, channels, SIDE, SIDE) or not np.isfinite(result).all():
        raise ValueError("invalid portrait style output")
    values = result[0].transpose(1, 2, 0)
    return np.rint(((values * F(gain) + F(1)) * F(127.5)).clip(0, 255)).astype(np.uint8)


def portrait_matrix(*, matrix, frame):
    normalized = matrix.copy()
    normalized[:, :2] *= np.asarray(frame.shape[1::-1], dtype=F)
    return (normalized / F(SIDE)).astype("<f4").tobytes()


class PortraitStyle:
    @classmethod
    def load(cls, *, folder, head):
        session = load_style(folder=folder, name=MODEL, size=1958585, digest=SHA256)
        mean = np.frombuffer(_read_model(root=Path(head), key="mean"), "<f4").reshape(106, 2)
        return cls(mean=mean, session=session)

    def __init__(self, *, mean, session):
        self.mean = mean
        self.session = session

    def encode(self, *, frame, points):
        import cv2

        matrix = style_affine(points=points, mean=self.mean)
        rgba = cv2.warpAffine(frame, matrix, (SIDE, SIDE), flags=cv2.INTER_LINEAR)
        rgb = rgba[:, :, :3].astype(F)
        rgb *= F(.0078)
        rgb -= F(1)
        tensor = np.ascontiguousarray(rgb.transpose(2, 0, 1)[None])
        result = self.session.run(["430"], {"data": tensor})[0]
        image = portrait_texture(result=result)
        return portrait_matrix(matrix=matrix, frame=frame) + image.tobytes()
