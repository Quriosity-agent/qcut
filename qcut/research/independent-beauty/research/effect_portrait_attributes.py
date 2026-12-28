"""Per-track portrait style selection and expression votes."""
from collections import deque
from pathlib import Path
from typing import NamedTuple
import struct

import numpy as np

from alignment_sampling import signed_input
from alignment_transform import anchor_transform
from effect_mask_network import load_mask_network


NETWORKS = {
    "age": (191191, "112913cf4b2561fa1c10ca3999801d0e6ced5ac051f7246b7c64c2f122a73afb"),
    "exp": (220886, "854a12a455333060ac707e917d58962ab294a3d431a6e81bac323c9ae68c8881"),
}
TARGETS = {
    224: (112, 75.7, 112, 147.87),
    256: (126.74, 76.148, 126.74, 179.25),
}


def attribute_input(*, frame, points, side):
    if side not in TARGETS:
        raise ValueError("unexpected portrait attribute input size")
    target = np.asarray(TARGETS[side], np.float32)
    matrix, _ = anchor_transform(points=points, target=target)
    return signed_input(frame=frame, forward=matrix, size=(side, side))


def probabilities(*, scores, count):
    values = np.asarray(scores)
    if (values.shape != (1, 1, 1, count) or not np.isfinite(values).all()
            or values.min() < 0 or values.max() > 1 or abs(float(values.sum()) - 1) > .001):
        raise ValueError("invalid portrait attribute probability")
    return values.reshape(-1)


def style_vote(*, history, probability, angles):
    pose = np.asarray(angles, dtype=np.float32)
    if pose.shape != (3,) or not np.isfinite(pose).all():
        raise ValueError("invalid portrait orientation")
    # Retain the ten most frontal observations, weighted in degrees.
    distance = np.abs(np.rad2deg(pose)).sum()
    recent = sorted([*history, (distance, probability)], key=lambda item: item[0])[:10]
    weights = [1. / max(1., float(d)) for d, _ in recent]
    score = np.float32(np.average([p for _, p in recent], weights=weights))
    if score > np.float32(.6):
        return 1, recent
    if score < np.float32(.4):
        return 2, recent
    return -1, recent


class Attributes(NamedTuple):
    identifier: int
    gender: int
    expression: int

    def packet(self):
        return struct.pack("<IiI", self.identifier, self.gender, self.expression)


def attribute_predictor(*, folder, kind):
    output, side = {"age": ("prob_gender", 224), "exp": ("prob_exp", 256)}[kind]
    root = Path(folder)
    if not root.is_absolute() or root.is_symlink() or not root.is_dir():
        raise ValueError("invalid portrait attribute pack")

    name = f"effect-attribute-{kind}-v1.npz"
    size, digest = NETWORKS[kind]
    network = load_mask_network(path=root / name, name=name, size=size, digest=digest,
                                width=side, height=side)

    def predict(tensor):
        results = network(inputs={"data": (tensor, (2, 7))})
        return results[output]["data"]

    return predict


class StyleState(NamedTuple):
    identifier: int
    count: int
    gender: int
    samples: list


def next_style(*, previous, age, frame, points, identifier, angles):
    if type(identifier) is not int or not 0 <= identifier <= 0xffffffff:
        raise ValueError("invalid attribute face identifier")
    changed = previous is None or previous.identifier != identifier
    count = 2 if changed else previous.count + 1
    gender = -1 if changed else previous.gender
    samples = [] if changed else previous.samples
    # The detector first publishes at count two. A selected branch stays locked.
    if gender == -1 and (changed or count % 12 == 0):
        data = attribute_input(frame=frame, points=points, side=224)
        probability = probabilities(scores=age(data), count=2)[1]
        gender, samples = style_vote(history=samples, probability=probability, angles=angles)
    return StyleState(identifier, count, gender, samples)


class PortraitAttributes:
    @classmethod
    def load(cls, *, folder):
        return cls(age=attribute_predictor(folder=folder, kind="age"),
                   expression=attribute_predictor(folder=folder, kind="exp"))

    def __init__(self, *, age, expression):
        self.age = age
        self.expression = expression
        self.history = deque(maxlen=4)
        self.reset()

    def reset(self):
        self.style = None
        self.history.clear()

    def update(self, *, frame, points, identifier, angles):
        style = next_style(previous=self.style, age=self.age, frame=frame, points=points,
                           identifier=identifier, angles=angles)
        data = attribute_input(frame=frame, points=points, side=256)
        label = int(probabilities(scores=self.expression(data), count=7).argmax())
        if self.style is None or self.style.identifier != identifier:
            self.history.clear()
        self.style = style
        self.history.append(label)
        # Ordered native vote buckets break ties in favour of the lowest index.
        voted = int(np.bincount(self.history, minlength=7).argmax())
        return Attributes(identifier, style.gender, voted)
