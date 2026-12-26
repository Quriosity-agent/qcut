"""One selected effect skeleton. A coarse detection seeds a same-frame refinement."""
import hashlib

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


def detect(*, rgb, model):
    tensor = coarse_tensor(rgb=rgb)
    th, tw = tensor.shape[:2]
    h, w = rgb.shape[:2]
    heat, fields = _run(model=model, tensor=tensor)
    groups = decode_joints(heatmap=heat, fields=fields)
    if not groups:
        return None
    _, roi = crop_layout_and_roi([0, 0, w, h], (tw, th))
    return select_seed(people=map_local_to_global(groups, (tw, th), roi))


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
    # Pruning counts detections before the per-joint confidence gate.
    for i, point in enumerate(current):
        threshold = .2 if previous[i][3] else .5
        if point[3] and point[2] < threshold:
            current[i] = [-1, -1, 0., 0]
    # Rounding a double exp to float changes the integer joint at truncation boundaries.
    return box, smooth_keypoints(current, previous, max(box[2:]), .03, exponential=scalar_exp())


class EffectPose:
    def __init__(self, *, models):
        self.models = models
        self.reset()

    def reset(self):
        self.previous = None
        self.size = None
        self.coarse_only = False

    def update(self, *, algorithm):
        size = algorithm.shape[1::-1]
        validate_frame(frame=algorithm, size=size)
        if min(size) > 640 or min(size) * 7 < max(size):
            raise ValueError('unsupported effect skeleton dimensions')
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
