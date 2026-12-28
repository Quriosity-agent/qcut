"""Single and paired skeleton tracking for independent effect layers."""
import hashlib
import math

import numpy as np

from algorithm_frame import validate_frame
from alignment_probability import scalar_exp
from body_skeleton_decode import (REFINE_SIZE, crop_layout_and_roi, map_local_to_global,
                                  refine_tensor, smooth_keypoints, tracking_body_box)
from body_skeleton_identity import select_seed
from effect_body_peaks import decode_joints
from independent_session_cache import cpu_session

MODELS = {
    'coarse': ('effect-body-coarse-v1.onnx', 538465,
               '8d9f88403ef1caf1d7cc8ac41bd4711667592ff7ab5600bc416c694c657b1474'),
    'refine': ('effect-body-refine-v1.onnx', 936408,
               '968103b31368330784fb391aba73a01aa5838670ca25e15509b1261756bf73aa'),
}


def _read_model(*, root, key):
    name, size, digest = MODELS[key]
    path = root / name
    if path.is_symlink() or not path.is_file() or path.stat().st_size != size:
        raise ValueError('missing or invalid effect skeleton model')
    with path.open('rb') as stream:
        data = stream.read(size + 1)
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError('unrecognized effect skeleton model')
    return data


def load_pose_models(*, root):
    verified = {key: _read_model(root=root, key=key) for key in MODELS}
    return {key: cpu_session(data=data, optimize=True) for key, data in verified.items()}


def _run(*, model, tensor):
    return model.run(None, {'data': tensor[None].astype(np.int8)})


def coarse_tensor(*, rgb):
    height, width = rgb.shape[:2]
    longest = max(width, height)
    tw, th = (((round(d * 224 / longest) + 15) // 16) * 16 for d in (width, height))
    # The detector truncates both projected edges independently. A 128x227
    # input occupies columns [0,127), even though its ideal width rounds to 126.
    return refine_tensor(rgb, [0, 0, width, height], out_h=th, out_w=tw)


def detect_people(*, rgb, model):
    tensor = coarse_tensor(rgb=rgb)
    th, tw = tensor.shape[:2]
    h, w = rgb.shape[:2]
    heat, fields = _run(model=model, tensor=tensor)
    groups = decode_joints(heatmap=heat, fields=fields)
    if not groups:
        return []
    _, roi = crop_layout_and_roi([0, 0, w, h], (tw, th))
    people = map_local_to_global(groups, (tw, th), roi)
    return [seed for person in people if (seed := select_seed(people=[person]))]


def detect(*, rgb, model):
    return next(iter(detect_people(rgb=rgb, model=model)), None)


def tracking_window(*, previous, size):
    box = tracking_body_box(previous, size, head_recovery=5)
    if box is None:
        return None
    x, y, width, height = box
    if previous[8][3] and previous[11][3]:
        cx = (previous[8][0] + previous[11][0]) * .5
    elif previous[1][3]:
        cx = previous[1][0]
    else:
        cx = x + width * .5
    return box, (cx, y + height * .5)


def refine(*, rgb, previous, model, window=None):
    window = window or tracking_window(previous=previous, size=rgb.shape[1::-1])
    if window is None:
        return None
    box, center = window
    tensor = refine_tensor(rgb, box, center=center)
    heat, = _run(model=model, tensor=tensor)
    local = decode_joints(heatmap=heat)
    if not local:
        return None
    _, roi = crop_layout_and_roi(box, center=center)
    current = select_seed(people=map_local_to_global(local, REFINE_SIZE, roi))
    if current is None:
        return None
    return box, merge_joints(current=current, previous=previous, scale=max(box[2:]))


def merge_joints(*, current, previous, scale):
    # Pruning counts detections before the per-joint confidence gate.
    for i, point in enumerate(current):
        threshold = .2 if previous[i][3] else .5
        if point[3] and point[2] < threshold:
            current[i] = [-1, -1, 0., 0]
    # Rounding a double exp to float changes the integer joint at truncation boundaries.
    return smooth_keypoints(current, previous, scale, .03, exponential=scalar_exp())


def pose_size(*, algorithm):
    size = algorithm.shape[1::-1]
    validate_frame(frame=algorithm, size=size)
    if min(size) > 640 or min(size) * 7 < max(size):
        raise ValueError('unsupported effect skeleton dimensions')
    return size


class EffectPose:
    def __init__(self, *, models):
        self.models = models
        self.reset()

    def reset(self):
        self.previous = None
        self.size = None
        self.coarse_only = False

    def update(self, *, algorithm):
        size = pose_size(algorithm=algorithm)
        rgb = algorithm[..., :3]
        if self.size != size:
            self.reset()
        previous = self.previous
        window = None
        if previous is None:
            previous = detect(rgb=rgb, model=self.models['coarse'])
            if self.coarse_only:
                self.coarse_only = False
                return None
        else:
            window = tracking_window(previous=previous, size=size)
            if window is None:
                # A failed crop leaves zero refinement iterations on the next
                # detection. That seed is discarded before normal reacquisition.
                self.previous = None
                self.coarse_only = True
                return None
        current = None if previous is None else refine(
            rgb=rgb, previous=previous, model=self.models['refine'], window=window)
        self.previous = current[1] if current is not None else None
        self.size = size
        return current


def paired_windows(*, people, size):
    windows = [tracking_window(previous=joints, size=size) for joints in people]
    if len(windows) != 2 or not all(windows):
        return windows
    i, j = sorted(range(2), key=lambda k: windows[k][1][0])
    left, right = windows[i][0], windows[j][0]
    width = min(left[0] + left[2], right[0] + right[2]) - max(left[0], right[0])
    height = min(left[1] + left[3], right[1] + right[3]) - max(left[1], right[1])
    if min(width, height) <= 0:
        return windows
    area = width * height
    areas = [box[2] * box[3] for box in (left, right)]
    if .8 * min(areas) <= area <= .3 * max(areas):
        return windows
    overlap = int(min(left[2], right[2]) * .3)
    edges = left[0] + left[2], right[0]
    if edges[0] - edges[1] < overlap:
        return windows
    # Move only the crop edges. Each sampler retains its original hip/neck center.
    necks = people[i][1], people[j][1]
    midpoint = int((sum(p[0] for p in necks) if all(p[3] for p in necks) else sum(edges)) * .5)
    start = int(midpoint - overlap * .5)
    left[2] = int(midpoint + overlap * .5) - left[0]
    right[2] -= start - right[0]
    right[0] = start
    return [w if min(w[0][2:]) >= 32 else None for w in windows]


_JOINT_SIGMAS = (.026, .079, .079, .072, .062, .079, .072, .062, .107, .087, .089,
                 .107, .087, .089, .025, .025, .035, .035)


def pose_similarity(*, current, previous, scale):
    scores = []
    for a, b, sigma in zip(current, previous, _JOINT_SIGMAS, strict=True):
        if a[3] and b[3]:
            d2 = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2
            scores.append(math.exp(-.5 * d2 / (max(1, scale) * sigma) ** 2))
    return sum(scores) / len(scores) if len(scores) >= 6 else 0.


class PairedPose:
    def __init__(self, *, models):
        self.models = models
        self.reset()

    def reset(self):
        self.targets = []
        self.size = None
        self.next_slot = None
        self.age = 0
        self.coarse_only = False

    def _refresh(self, *, rgb):
        previous = self.targets[0][1]
        people = detect_people(rgb=rgb, model=self.models['coarse'])
        if not people:
            self.targets = []
            self.coarse_only = True
            return
        scale = max(self.size)
        # Detection order is outermost. The first match consumes the sole free track.
        for index, person in enumerate(people):
            if pose_similarity(current=person, previous=previous, scale=scale) <= 0:
                continue
            joints = merge_joints(current=people.pop(index), previous=previous, scale=scale)
            self.targets[0] = (self.targets[0][0], joints)
            break
        if people:
            self.targets.append((None, people[0]))

    def update(self, *, algorithm):
        size = pose_size(algorithm=algorithm)
        if self.size != size:
            self.reset()
            self.size = size
        rgb = algorithm[..., :3]
        if not self.targets:
            people = detect_people(rgb=rgb, model=self.models['coarse'])
            self.age = 0
            if self.coarse_only or not people:
                self.coarse_only = False
                return []
            self.targets = [(None, person) for person in people[:2]]
            self.next_slot = None
        elif len(self.targets) == 1 and self.age >= 30:
            # Refresh consumes the frame's single inference budget. Publish on the next refinement.
            published = self.targets.copy()
            self._refresh(rgb=rgb)
            self.next_slot = 0
            self.age = 0
            return published
        windows = paired_windows(people=[target[1] for target in self.targets], size=size)
        # Stable priority ties are broken by the sampler's left-to-right order.
        if self.next_slot is None:
            self.next_slot = min(range(len(windows)), key=lambda k: windows[k][1][0] if windows[k] else math.inf)
        slot = self.next_slot % len(self.targets)
        self.next_slot = 1 - slot
        self.age += 1
        active = []
        for i, ((box, joints), window) in enumerate(zip(self.targets, windows, strict=True)):
            if not window:
                continue
            if i != slot:
                active.append((box or window[0], joints))
                continue
            result = refine(rgb=rgb, model=self.models['refine'], previous=joints, window=window)
            if result:
                active.append(result)
        self.coarse_only = not active and not any(windows)
        self.targets = active
        return active
