"""Legacy effect SSD with a separate private ONNX and inclusive face rectangles."""
import hashlib

import numpy as np

from algorithm_frame import validate_frame
from detection_order import native_score_order
from independent_session_cache import cpu_session

from vendor.face_detector import frame_rectangles, suppress_ordered

MODEL_SHA256 = "0fdc623755dc1baea95fa2a5fafbc24c15ef4ed5d5bb91ecf6c1ada8578b3eb9"
MODEL_FILENAME = "effect-face-ssd-v1.onnx"
STRIDES = (8, 16, 32)
MINIMUM = (4, 16, 32)
ANCHORS = ((14, 18), (28, 36), (56, 73))
REG_FRACTIONS = (6, 7, 7)
CLS_FRACTIONS = (4, 5, 5)


HEAD_NAMES = tuple(f"rpn_{kind}/{stride}s" for kind in ("bbox_pred", "cls_score") for stride in STRIDES)


def network_size(*, size):
    width, height = size
    if min(size) < 16 or max(size) > 4096:
        raise ValueError("unsupported effect detector input size")
    scaled = int(np.float32(max(size)) * np.float32(128 / min(size)))
    blocks, remainder = divmod(scaled, 32)
    aligned = (blocks + (remainder > 16)) * 32
    if aligned > 2048:
        raise ValueError("unsupported effect detector aspect ratio")
    return (128, aligned) if width < height else (aligned, 128)


def sample(*, rgba, target):
    # mobilecv2 uses a double-precision nearest-neighbor step before BGR centering.
    width, height = target
    x = (np.arange(width) * (1.0 / (width / rgba.shape[1]))).astype(np.intp)
    y = (np.arange(height) * (1.0 / (height / rgba.shape[0]))).astype(np.intp)
    bgr = rgba[y[:, None], x[None, :], 2::-1]
    return np.ascontiguousarray(bgr.transpose(2, 0, 1)[None], dtype=np.float32) - 128


def proposals(*, reg, cls, index, size):
    count = 3 if index == 2 else 2
    classes = cls.reshape(*cls.shape[:2], 2, count).astype(np.float32)
    exponent = np.exp((classes * np.float32(2 ** -CLS_FRACTIONS[index])).astype(np.float64)).astype(np.float32)
    scores = exponent[:, :, 1] / (exponent[:, :, 0] + exponent[:, :, 1])
    y, x, a = np.nonzero(scores >= np.float32(0.6))
    reg = reg.reshape(*reg.shape[:2], 4, count)
    offsets = reg[y, x, :, a].astype(np.float32) * np.float32(2 ** -REG_FRACTIONS[index])
    multiplier = np.array([1, 1.4142, 2], np.float32)[a, None]
    extent = np.array(ANCHORS[index], np.float32) * multiplier
    centers = np.column_stack((x, y)).astype(np.float32) * np.float32(STRIDES[index])
    mid = centers + offsets[:, :2] * extent
    predicted = extent * np.exp(offsets[:, 2:].astype(np.float64)).astype(np.float32)
    start = mid - predicted * np.float32(0.5)
    points = np.column_stack((start, start + predicted - 1))
    points = np.clip(np.trunc(points), 0, np.tile(np.asarray(size, np.float32) - 1, 2))
    valid = np.all(points[:, 2:] - points[:, :2] + 1 >= MINIMUM[index], axis=1)
    return np.column_stack((points[valid], scores[y, x, a][valid]))


def decode(*, heads, size, scales):
    boxes = np.concatenate([proposals(reg=heads[i], cls=heads[i + 3], index=i, size=size) for i in range(3)])
    boxes = boxes[native_score_order(scores=boxes[:, 4], before=1000)]
    final = suppress_ordered(boxes=boxes, before=1000, after=200, threshold=0.3)
    return frame_rectangles(boxes=final, scales=scales), final[:, 4]


class EffectFaceDetector:
    def __init__(self, *, model):
        if model.is_symlink() or not model.is_file() or model.stat().st_size > 128 * 1024:
            raise ValueError("invalid effect detector file")
        payload = model.read_bytes()
        if hashlib.sha256(payload).hexdigest() != MODEL_SHA256:
            raise ValueError("unsupported effect detector identity")
        self.session = cpu_session(data=payload)

    def detect(self, *, rgba, prepared_algorithm):
        if prepared_algorithm is not True or not isinstance(rgba, np.ndarray) or rgba.ndim != 3:
            raise ValueError("prepared effect algorithm frame required")
        size = rgba.shape[1], rgba.shape[0]
        validate_frame(frame=rgba, size=size)
        target = network_size(size=size)
        data = sample(rgba=rgba, target=target)
        outputs = self.session.run(list(HEAD_NAMES), {"data": data})
        scales = np.asarray(target, np.float32) / np.asarray(size, np.float32)
        rects, scores = decode(heads=[head[0] for head in outputs], size=target, scales=scales)
        return {"rects": rects, "scores": scores}
