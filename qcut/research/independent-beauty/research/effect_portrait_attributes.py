"""One tracked portrait, with a locked style selection and the native expression vote."""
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


def decision(*, scores, count):
    values = np.asarray(scores)
    if (values.shape != (1, 1, 1, count) or not np.isfinite(values).all()
            or values.min() < 0 or values.max() > 1 or abs(float(values.sum()) - 1) > .001):
        raise ValueError("invalid portrait attribute probability")
    return int(values.argmax())


class Attributes(NamedTuple):
    identifier: int
    gender: int
    expression: int

    def packet(self):
        return struct.pack("<III", self.identifier, self.gender, self.expression)


class PortraitAttributes:
    @classmethod
    def load(cls, *, folder):
        root = Path(folder)
        if not root.is_absolute() or root.is_symlink() or not root.is_dir():
            raise ValueError("invalid portrait attribute pack")

        def predictor(*, kind, output, side):
            name = f"effect-attribute-{kind}-v1.npz"
            size, digest = NETWORKS[kind]
            network = load_mask_network(path=root / name, name=name, size=size, digest=digest,
                                        width=side, height=side)

            def predict(tensor):
                results = network(inputs={"data": (tensor, (2, 7))})
                return results[output]["data"]

            return predict

        return cls(age=predictor(kind="age", output="prob_gender", side=224),
                   expression=predictor(kind="exp", output="prob_exp", side=256))

    def __init__(self, *, age, expression):
        self.age = age
        self.expression = expression
        self.history = deque(maxlen=4)
        self.reset()

    def reset(self):
        self.identifier = None
        self.gender = None
        self.history.clear()

    def update(self, *, frame, points, identifier):
        if type(identifier) is not int or not 0 <= identifier <= 0xffffffff:
            raise ValueError("invalid attribute face identifier")
        changed = self.identifier != identifier
        gender = self.gender
        if changed:
            # The cartoon script keeps its selected network until the face ID changes.
            data = attribute_input(frame=frame, points=points, side=224)
            gender = 2 - decision(scores=self.age(data), count=2)
        data = attribute_input(frame=frame, points=points, side=256)
        label = decision(scores=self.expression(data), count=7)
        if changed:
            self.history.clear()
            self.identifier = identifier
            self.gender = gender
        self.history.append(label)
        # Ordered native vote buckets break ties in favour of the lowest index.
        voted = int(np.bincount(self.history, minlength=7).argmax())
        return Attributes(identifier, gender, voted)
