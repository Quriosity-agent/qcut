"""Temporal face driver for animated 3D effect meshes."""

import hashlib
from pathlib import Path

import cv2
import numpy as np

from alignment_probability import scalar_exp
from independent_session_cache import cpu_session

MODEL_FILENAME = "effect-avatar-v1.onnx"
MODEL_SHA256 = "5d3fc34a4e4106dc3702a7625a95735970ca5183c283dd09945ad373fe3332ed"
OUTPUTS = ["fc6_rot", "fc6_trans", "fc6_e", "fc6_scale", "fc6_add", "fc_landmark_240"]
EXP = np.vectorize(scalar_exp(), otypes=["f"])
AXIS_RANGE = np.radians(np.array([120, 90, 30], np.float32))
EYE_PAIR = [27, 38]
TIED = np.array([[1, 25, 9, 16, 18, 19, 23, 4, 26, 27, 28, 29, 31, 32, 39, 49],
                 [13, 24, 6, 22, 20, 21, 48, 41, 40, 38, 37, 36, 15, 33, 43, 47]])
REVERSE = np.array([[2, 45, 30, 0], [11, 46, 35, 12]])
DIRECTED = REVERSE.ravel()


def ranges():
    low = np.full(51, .05, np.float32)
    gain = np.full(51, 1.7391305, np.float32)
    for channels, start, scale in [
        ([0, 12, 30, 35], .15, 1 / .35),
        ([2, 11, 45, 46], .02, 1.8867923),
        (EYE_PAIR, 0, 1),
        ([3, 24, 25, 29, 36], .1, 1 / .3),
        ([42], .275, 1 / .225),
        ([44], .275, 5.71428633),
        ([23, 48], .1, 1 / .35),
        ([8, 50], .05, 1.81818175),
        ([18, 20], .05, 2.702703),
        ([5, 7], .13, 1.92307699),
        ([4, 41], .2, 2.49999976),
    ]:
        low[channels], gain[channels] = start, scale
    return low, gain


LOW, GAIN = ranges()


def blend(current, previous, weight):
    return (current + (previous - current).astype(np.float64) * weight).astype(np.float32)


def crop_matrix(*, landmarks):
    # The two anchors are midpoints, including the outer lip corners.
    anchors = landmarks[[55, 58, 84, 90]].reshape(2, 2, 2).mean(1)
    source = np.array([[u, v, 1, 0] for x, y in anchors
                       for u, v in ((x, y), (y, -x))], np.float32)
    source[1::2, 2:] = [0, 1]
    target = np.array([128, 256 * 5 / 14, 128, 256 * 9 / 14], np.float32)
    ok, params = cv2.solve(source, target)
    if not ok or not np.isfinite(params).all():
        raise ValueError("invalid avatar anchors")
    u, v, x, y = params.ravel()
    return np.array([[u, v, x], [-v, u, y]], np.float32)


class AvatarCrop:
    def __init__(self):
        self.identifier = None
        self.previous = None
        self.mean = np.zeros((2, 3), np.float32)
        self.count = 0
        self.clock = 0

    def step(self, *, landmarks, identifier):
        matrix = crop_matrix(landmarks=landmarks)
        rate = np.float32(1)
        if self.clock >= 2:
            delta = np.abs(self.previous - matrix)
            weights = EXP(np.divide(-20 * delta, self.mean, where=self.mean > 1e-8,
                                    out=np.zeros_like(delta)))
            matrix = blend(matrix, self.previous, weights)
            rate = weights.min()
        if self.clock:
            factor = 1 / (self.count + 1)
            self.mean = cv2.addWeighted(self.mean, self.count * factor,
                                        abs(matrix), factor, 0)
            self.count += 1
        # A subject switch resets the clock *after* cropping. The running mean survives.
        self.clock = min(100, self.clock + 1) if self.identifier == identifier else 0
        self.identifier = identifier
        self.previous = matrix
        return matrix, rate


def pair_expressions(values):
    left, right = values[TIED]
    link = np.maximum(1 - 7 * abs(left - right).astype(np.float64), 0).astype(np.float32)
    base = link * np.maximum(left, right)
    values[TIED] = base + values[TIED].astype(np.float64) * (1 - link)
    values[REVERSE] = values[REVERSE[::-1]]
    for a, b in [(0, 12), (30, 35)]:
        values[a] = values[b] = (values[a] + values[b]) * .5


def drive_expressions(values):
    eyes = values[EYE_PAIR]
    values[:51] = np.clip((values[:51] - LOW) * GAIN, 0, 1)
    values[EYE_PAIR] = eyes
    for a, b in [(11, 46), (2, 45)]:
        left, right = values[a], values[b]
        if left <= right:
            values[a] = 0
        if right <= left:
            values[b] = 0
    for a, b in [(35, 12), (30, 0)]:
        delta = values[a] - values[b]
        values[a], values[b] = max(delta, 0), max(-delta, 0)
    if not (values[46] or values[45]):
        values[[11, 2]] *= .6


class AvatarMotion:
    def __init__(self):
        self.raw = self.driven = self.rotation = self.translation = self.scale = None
        self.eye_range = (1., 0.)
        self.feature = np.float32(0)
        self.enabled = self.direction = False
        self.streak = 0

    def feature_weight(self, *, value, tracked):
        level = np.clip((value * np.float32(1 / 3) - np.float32(.05)) * np.float32(4 / 3), 0, 1)
        was_enabled = self.enabled
        if not tracked:
            self.enabled = self.direction = level >= .5
            self.streak = 0
        else:
            if level < .15 or level > .55:
                increasing = level > .55
                self.streak = (self.streak if self.direction == increasing else 0) + 1
                self.direction = increasing
                if self.streak >= (3 if increasing else 7):
                    self.enabled = increasing
            else:
                self.direction = True
            rate = np.float32(.05 if self.enabled == was_enabled else .7)
            level = blend(self.feature, level, rate)
        self.feature = level
        return level

    def step(self, *, prediction, clock, rate):
        rotation, translation, expressions, scale, feature, _ = prediction
        translation = translation * -scale
        tracked = clock >= 2
        extra = self.feature_weight(value=feature[0], tracked=tracked)
        values = np.append(expressions, np.float32(extra))
        if tracked:
            rates = -8 * abs(self.raw[:51] - values[:51])
            rates[EYE_PAIR] *= .4
            weights = EXP(rates)
            values[:51] = blend(values[:51], self.raw[:51], weights)
            scale = blend(scale, self.scale, min(rate, weights[7]))
            weights = EXP(-40 * abs(rotation - self.rotation) / AXIS_RANGE)
            rotation = blend(rotation, self.rotation, weights)
            translation = blend(translation, self.translation, rate)
        self.rotation, self.translation, self.scale = rotation, translation, scale
        self.raw = values.copy()
        pair_expressions(values)
        if tracked:
            lo, hi = self.eye_range
            eyes = values[EYE_PAIR]
            lo = np.clip(min(lo, eyes.min()), .2, .3)
            hi = np.clip(max(hi, eyes.max()), .7, .8)
            values[EYE_PAIR] = np.clip((eyes - lo) / (hi - lo), 0, 1)
            self.eye_range = (lo, hi)
        else:
            self.eye_range = (1., 0.)
        drive_expressions(values)
        if tracked:
            current = values[DIRECTED]
            previous = self.driven[DIRECTED]
            values[DIRECTED] = blend(current, previous, EXP(-20 * abs(current - previous)))
        self.driven = values
        return values



def restore_landmarks(*, prediction, matrix):
    # The determinant rounds once at float precision before the double-precision inverse.
    a, b, x, d, e, y = matrix.ravel()
    det = np.float32(np.float64(a) * e - b * d)
    if not np.isfinite(det) or det <= 0:
        raise ValueError("invalid avatar crop")
    inverse = np.array([[e, -b], [-d, a]], np.float64) * (1 / float(det))
    shift = -(inverse[:, 0] * x + inverse[:, 1] * y).astype(np.float32)
    inverse = inverse.astype(np.float32)
    uv = prediction.reshape(-1, 2) * 255
    mapped = uv[:, :1] * inverse[:, 0] + uv[:, 1:].astype(np.float64) * inverse[:, 1]
    return mapped.astype(np.float32) + shift


class DriverLandmarks:
    def __init__(self, *, size):
        self.previous = None
        self.delta = None
        self.scale = np.float32(min(size) / 24)

    def step(self, *, points, clock):
        if not clock:
            self.previous = points
            self.delta = None
            return points
        delta = points - self.previous
        if self.delta is not None:
            delta = blend(delta, self.delta, np.float32(.2))
        self.delta = delta
        rate = np.exp(-np.sqrt((abs(delta) / self.scale).astype(np.float64)))
        self.previous = blend(points, self.previous, rate.astype(np.float32))
        return self.previous


class AvatarDriver:
    def __init__(self, *, root, size):
        path = Path(root) / MODEL_FILENAME
        if path.is_symlink() or not path.is_file() or path.stat().st_size != 3100555:
            raise ValueError("invalid avatar model file")
        model = path.read_bytes()
        if hashlib.sha256(model).hexdigest() != MODEL_SHA256:
            raise ValueError("unexpected avatar model")
        self.session = cpu_session(data=model, optimize=True)
        self.size = size
        self.reset()

    def reset(self):
        self.crop = AvatarCrop()
        self.motion = AvatarMotion()
        self.landmarks = DriverLandmarks(size=self.size)

    def step(self, *, rgba, landmarks, identifier):
        matrix, rate = self.crop.step(landmarks=landmarks, identifier=identifier)
        sample = cv2.warpAffine(rgba, matrix, (256, 256), flags=cv2.INTER_NEAREST)
        tensor = np.ascontiguousarray(sample[None, :, :, 2::-1], np.int16)
        tensor -= 128
        outputs = self.session.run(OUTPUTS, {"data": tensor})
        prediction = [a.ravel() for a in outputs]
        if not all(np.isfinite(a).all() for a in prediction):
            raise ValueError("nonfinite avatar prediction")
        clock = self.crop.clock
        weights = self.motion.step(prediction=prediction, clock=clock, rate=rate)
        projected = restore_landmarks(prediction=prediction[-1], matrix=matrix)
        tracked = self.landmarks.step(points=projected, clock=clock)
        return (weights, tracked[:106]) if clock else (None, landmarks)


def avatar_folder(*, flags):
    if (len(flags) not in (6, 8) or flags[:2] != ["--managed-frames", "--avatar-models"]
            or flags[3] != "--effect-models" or flags[5] != "--face-camera"
            or (len(flags) == 8 and flags[6] != "--camera-library")):
        raise ValueError("invalid avatar capture flags")
    root = Path(flags[2])
    if not root.is_absolute() or root.is_symlink() or not root.is_dir():
        raise ValueError("expected absolute avatar model directory")
    return root


class AvatarReader:
    def __init__(self, *, folder, detect, camera, size, width, height):
        self.detect = detect
        self.camera = camera
        self.size = size
        self.to_pixels = np.array([width, height], np.float32) / np.asarray(size, np.float32)
        self.driver = AvatarDriver(root=folder, size=size)
        self.subject = self.source = None
        self.sequence = 0

    def reset(self):
        self.detect.reset()
        self.camera(points=None)
        self.driver.reset()
        self.subject = self.source = None
        self.sequence = 0

    def __call__(self, *, rgba):
        from algorithm_frame import resize_rgba

        packet = np.zeros(65, dtype="<f4")
        if rgba.shape[1::-1] != self.size:
            rgba = resize_rgba(frame=rgba, size=self.size)
        result = self.detect(rgba=rgba)
        if not result:
            self.source = None
            self.camera(points=None)
            return packet.tobytes()
        identifier = result["identifier"]
        if identifier != self.subject:
            self.sequence += 1
            self.subject = identifier
        weights, points = self.driver.step(rgba=rgba, landmarks=result["camera_points"],
                                           identifier=identifier)
        # The fallback pose uses the detector ID. A driven pose uses a one-based
        # sequence ID. If they coincide, the same camera history continues.
        driven = weights is not None
        source = self.sequence if driven else identifier
        changed = source != self.source
        if changed:
            self.camera(points=None)
        self.source = source
        if driven:
            pose = self.camera(points=points * self.to_pixels, snap=changed)
        else:
            pose = self.camera(points=points, algorithm_size=self.size)
        if pose is not None:
            packet[0] = 2 if driven else 1
            packet[1:13] = pose
            if driven:
                packet[13:] = weights
        if not np.isfinite(packet).all():
            raise ValueError("nonfinite avatar packet")
        return packet.tobytes()
