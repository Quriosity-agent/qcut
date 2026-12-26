"""Independent single-face effect initialization and 120 px tracking."""
import hashlib
from threading import Lock

import numpy as np

from alignment_crop_transform import crop_matrices
from alignment_decode import map_affine
from body_face_policy import RejectedVideoFace
from independent_session_cache import cpu_session
from vendor.face_geometry import crop_pixels, crop_region, reorder_landmarks


MODEL_SHA256 = {
    "partial120": ("effect-face-partial-120.onnx", "9bc304c0b66218a5cdbe7dbfaee6f92f4052314183d85208c2bd4f191f593a48"),
    "seed120": ("effect-face-seed-120.onnx", "4c669603bd84ed82ea7c93c527099a68b7b19e134f3ea03f6f9f428a36d6c259"),
    120: ("effect-face-track-120.onnx", "a031baf8a3d518d270061b62c6dddca370db6e1ad051d3a6fd4e1dbd2c3fae5b"),
}


def absolute_effect_points(*, heads, order, inverse):
    # Seed and partial-face models predict coordinates, without the tracking mean.
    stage = reorder_landmarks(raw_pairs=heads["fc_landmark_s1"].reshape(106, 2), destinations=order)
    return stage, map_affine(points=stage, inverse=inverse)


def initialize_effect_face(*, algorithm, face, model, result):
    # The detection head takes a nearest-neighbour legacy crop even below 120 px.
    height, width = algorithm.shape[:2]
    region = crop_region(rect=face["initialization"]["box"], frame_size=(width, height),
                         expansion=1.4, legacy_anchor=True)
    if not 2 <= region.size <= 2048:
        raise ValueError("effect crop outside the supported size")
    crop = crop_pixels(frame=np.ascontiguousarray(algorithm[:, :, 2::-1]), region=region)
    indices = (np.arange(120) * (1 / (120 / region.size))).astype(np.intp)
    tensor = crop[indices[:, None], indices].astype(np.int16)[None] - 128
    forward, inverse = crop_matrices(rect=region.rect, network_size=(120, 120))
    heads = model.infer(tensor=tensor)
    _, result["seed"] = absolute_effect_points(heads=heads, order=face["order"], inverse=inverse)
    result["seed_crop"] = {"rect": region.rect, "resize": "nearest", "forward": forward, "inverse": inverse}
    result["heads"]["seed120"] = heads
    result["tensors"]["seed120"] = tensor


def accept_effect(*, probability, seed, partial=False):
    if type(seed) is not bool or type(partial) is not bool or seed and partial:
        raise ValueError("expected one effect face mode")
    count = 2 if seed or partial else 3
    if (not isinstance(probability, np.ndarray) or probability.shape != (1, 1, 1, count) or probability.dtype != np.float32
            or not np.isfinite(probability).all() or np.min(probability) < 0 or np.max(probability) > 1):
        raise ValueError("invalid effect face probability")
    p = probability.ravel()
    score = p[0] if seed or partial else np.float32(p[0] + p[2])
    threshold = np.float32(.9 if seed else .4)
    if score < threshold:
        raise RejectedVideoFace("effect face below acceptance threshold",
                                details={"score": float(score), "threshold": float(threshold)})
    return score


class EffectFaceHead:
    def __init__(self, *, root, key):
        name, digest = MODEL_SHA256[key]
        path = root / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 8 * 1024**2:
            raise ValueError("expected a local fixed-size effect alignment model")
        raw = path.read_bytes()
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError("unknown effect face alignment model")
        self.seed = key == "seed120"
        self.partial = key == "partial120"
        # Only the selected full or partial tracker needs an execution plan.
        # Retain the verified bytes so a later file change cannot affect this clip.
        self._model = raw
        self.session = None
        self._compile_lock = Lock()

    def prepare(self):
        # A face may arrive while the empty lead-in is preparing the same head.
        if self.session is not None:
            return
        with self._compile_lock:
            if self.session is None:
                self.session = cpu_session(data=self._model, optimize=True)
                self._model = None

    def infer(self, *, tensor):
        if (not isinstance(tensor, np.ndarray) or tensor.shape != (1, 120, 120, 3) or tensor.dtype != np.int16
                or np.min(tensor) < -128 or np.max(tensor) > 127):
            raise ValueError("expected a centered BGR 120 px image")
        self.prepare()
        names = ["fc_landmark_s1", "prob", "fc_pitch", "fc_yaw"]
        heads = dict(zip(names, self.session.run(names, {"data": tensor}), strict=True))
        for name, count in (("fc_landmark_s1", 212), ("fc_pitch", 1), ("fc_yaw", 1)):
            x = heads[name]
            if x.shape != (1, 1, 1, count) or x.dtype != np.float32 or not np.isfinite(x).all():
                raise ValueError("invalid effect facial output")
        accept_effect(probability=heads["prob"], seed=self.seed, partial=self.partial)
        return heads


def load_effect_alignment(*, root):
    return {key: EffectFaceHead(root=root, key=key) for key in MODEL_SHA256}
