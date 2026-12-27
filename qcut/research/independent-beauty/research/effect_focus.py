"""Per-image SSD2 detections and two independent alignment passes for follow cameras."""
import hashlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from algorithm_frame import resize_rgba
from alignment_assets import load_assets
from alignment_decode import OutOfFrameLandmarks
from alignment_infer import Stage1
from body_face_policy import RejectedVideoFace, VideoFacePolicy
from alignment_sequence import initialize, tracking_parameters
from body_face_duplicates import suppress_duplicates
from body_face_matching import tracked_rectangle
from body_face_slots import BodyFaceSlot
from body_face_metadata import DEGREE_TO_RADIAN, raw_roll, rectangle
from body_face_start import start_video_face
from detection_order import native_score_order
from detection_resize import resize_bgr
from independent_session_cache import cpu_session
from vendor.face_detector import frame_rectangles, suppress_ordered

FACE_LIMIT = 5
MODEL_FILENAME = "effect-focus-v1.onnx"
MODEL_SHA256 = "16a0cbac12e47b95d7ed245af17ced3d26d701ca8aaaafc0fb5e772e28d99bbc"
STRIDES = (8, 16, 32, 64)
HEAD_NAMES = tuple(f"bbox_head.{name}_convs.{i}.conv" for name in ("reg", "cls") for i in range(4))
ANCHORS = ((10, 12), (21, 25), (42, 50), (84, 101))
MINIMUM = (5, 11, 23, 46)
SCORE_FRACTIONS = (2, 3, 3, 4)


def network_size(*, size):
    width, height = size
    if min(size) < 16 or max(size) > 4096:
        raise ValueError("bounded focus camera image required")
    scaled = int(np.float32(max(size)) * np.float32(256 / min(size)))
    blocks, remainder = divmod(scaled, 64)
    aligned = (blocks + (remainder > 32)) * 64
    if aligned > 2048:
        raise ValueError("unsupported focus detector aspect ratio")
    return (256, aligned) if width < height else (aligned, 256)


def proposals(*, reg, cls, index, size):
    count = 3 if index == 3 else 2
    stride = STRIDES[index]
    expected = (1, size[1] // stride, size[0] // stride)
    if reg.shape != (*expected, 4 * count) or cls.shape != (*expected, 2 * count):
        raise ValueError("incompatible focus detector feature map")
    logits = cls.reshape(*expected[1:], count, 2)
    y, x, anchor = np.nonzero(logits[..., 0] >= logits[..., 1])
    choices = logits[y, x, anchor] * np.float32(2 ** -SCORE_FRACTIONS[index])
    exponent = np.exp(choices.astype(np.float64)).astype(np.float32)
    scores = exponent[:, 0] / (exponent[:, 0] + exponent[:, 1])
    offsets = reg.reshape(*expected[1:], count, 4)[y, x, anchor] * np.float32(.005)
    scale = np.array([1, 1.4142, 2], np.float32)[anchor, None]
    extent = np.array(ANCHORS[index], np.float32) * scale
    centers = np.column_stack((x, y)).astype(np.float32) * np.float32(stride)
    mid = centers + offsets[:, :2] * extent
    predicted = extent * np.exp(offsets[:, 2:].astype(np.float64)).astype(np.float32)
    start = mid - predicted * np.float32(.5)
    # SSD2 stores the far corner before applying the inclusive rectangle convention.
    points = np.column_stack((start, start + predicted))
    points = np.clip(np.trunc(points), 0, np.tile(np.array(size, np.float32) - 1, 2))
    valid = np.all(points[:, 2:] - points[:, :2] + 1 >= MINIMUM[index], axis=1)
    return np.column_stack((points[valid], scores[valid]))


def decode(*, heads, size, scales):
    rows = [proposals(reg=heads[i], cls=heads[i + 4], index=i, size=size) for i in range(4)]
    boxes = np.concatenate(rows)
    boxes = boxes[native_score_order(scores=boxes[:, 4], before=1500)]
    final = suppress_ordered(boxes=boxes, before=1500, after=200, threshold=.3)
    return frame_rectangles(boxes=final, scales=scales), final[:, 4]


class FocusDetector:
    def __init__(self, *, model):
        if model.is_symlink() or not model.is_file() or model.stat().st_size != 224774:
            raise ValueError("invalid focus camera detector file")
        data = model.read_bytes()
        if hashlib.sha256(data).hexdigest() != MODEL_SHA256:
            raise ValueError("unsupported focus camera detector identity")
        self.session = cpu_session(data=data, optimize=True)

    def detect(self, *, rgba):
        size = (rgba.shape[1], rgba.shape[0])
        target = network_size(size=size)
        bgr = np.ascontiguousarray(rgba[:, :, 2::-1])
        pixels = resize_bgr(pixels=bgr, size=target)
        tensor = np.ascontiguousarray(pixels.transpose(2, 0, 1)[None], np.float32) - 128
        heads = self.session.run(list(HEAD_NAMES), {"data": tensor})
        boxes, scores = decode(heads=heads, size=target, scales=np.array(np.divide(target, size), np.float32))
        return {"rects": boxes, "scores": scores}


class FocusStage(Stage1):
    def __init__(self, *, size, model, policy):
        super().__init__(size=size, model=model, probability_heads=True, fold_windows=True)
        self.policy = policy

    def infer(self, *, tensor):
        heads = super().infer(tensor=tensor)
        # Both stages use the 120px table. Rejected seeds must never reach the affine fit.
        self.policy.validate(heads=heads, size=120)
        return heads


def refine(*, rgba, box, root, assets, models):
    engine, warm, face, size = start_video_face(algorithm=rgba, box=box, model_root=root,
                                                assets=assets, models=models)
    # This second pass starts a new crop from the first raw 120px prediction.
    engine.transform = None
    engine.tracking_state = initialize(points=warm["tracked"], **tracking_parameters(face=face))
    return engine.process(rgba=rgba, size=size, index=1, face=face)


def focus_packet(result):
    output = np.zeros((FACE_LIMIT, 5), dtype="<f4")
    if len(result) > FACE_LIMIT:
        raise ValueError("too many focus subjects")
    for i, (box, angle) in enumerate(result):
        output[i, :4] = box
        output[i, 4] = angle
    if not np.isfinite(output).all():
        raise ValueError("invalid focus camera metadata")
    return output.tobytes()


def subject(*, result, size):
    points = result["tracked"]
    head = result["heads"][120]
    pose = max(abs(head[name].item()) for name in ("fc_yaw", "fc_pitch")) * DEGREE_TO_RADIAN
    confidence = np.float32(1) - head["prob"].reshape(-1)[0]
    accept_roll = confidence >= .7 and pose <= .6
    # Only the lower bounds are clamped. Faces can extend beyond the far edge.
    box = rectangle(np.maximum(points, 0), size)
    return box, raw_roll(points) * DEGREE_TO_RADIAN if accept_roll else 0


def select_subjects(*, candidates):
    if len(candidates) > 1:
        suppress_duplicates(slots=[slot for slot, _ in candidates])
    return [sample for slot, sample in candidates if slot.active]


_PARALLEL_FACES = 3
_aligners = ThreadPoolExecutor(max_workers=_PARALLEL_FACES, thread_name_prefix="effect-focus")


class FocusReader:
    def __init__(self, *, root, folder, size):
        directory = Path(folder)
        if not directory.is_absolute() or directory.is_symlink() or not directory.is_dir():
            raise ValueError("invalid focus model directory")
        self.detector = FocusDetector(model=directory / MODEL_FILENAME)
        self.policy = VideoFacePolicy(runtime=root.parent)
        self.assets = load_assets(path=root / "alignment-assets-v1.npz")
        self.models = {side: FocusStage(size=side, model=root / f"face-align-{side}.onnx", policy=self.policy)
                       for side in (120, 160)}
        self.root = root
        self.size = size
        self.reset()

    def reset(self):
        self.image = None
        self.subjects = []

    def _locate(self, *, frame, box):
        try:
            result = refine(rgba=frame, box=box, root=self.root, assets=self.assets,
                            models=self.models)
        except (OutOfFrameLandmarks, RejectedVideoFace):
            return None
        # Two detections can converge on one face. The last 120px head decides which one survives.
        confidence = np.float32(1) - result["heads"][120]["prob"].reshape(-1)[0]
        slot = BodyFaceSlot(active=True, confidence=confidence, box=tracked_rectangle(points=result["points"], size=self.size))
        return slot, subject(result=result, size=self.size)

    def __call__(self, *, rgba):
        frame = resize_rgba(frame=rgba, size=self.size)
        if self.image is not None and np.array_equal(self.image, frame):
            return self.subjects
        subjects = []
        boxes = self.detector.detect(rgba=frame)["rects"]
        offset = 0
        while offset < len(boxes) and len(subjects) < FACE_LIMIT:
            batch = boxes[offset:offset + min(_PARALLEL_FACES, FACE_LIMIT - len(subjects))]
            offset += len(batch)
            if len(batch) == 1:
                candidates = [self._locate(frame=frame, box=batch[0])]
            else:
                # Never reorder candidates by completion time or refine past the last available slot.
                candidates = _aligners.map(lambda box: self._locate(frame=frame, box=box), batch)
            subjects.extend(face for face in candidates if face is not None)
        self.image = frame.copy()
        self.subjects = select_subjects(candidates=subjects)
        return self.subjects
