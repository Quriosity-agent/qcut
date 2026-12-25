"""Optional presence classifier for the 128-pixel video effect profile."""

import hashlib
from pathlib import Path

import numpy as np


HEAD_FILE = "portrait-v15-fc.f32"
HEAD_SHA256 = "e1bf9cc72ef2adfe3559625da8875e48ac8e1fae90b62485fb00562f3dca04ce"
HEAD_BYTES = (2 * 128 + 2) * 4
FEATURE_MODEL_SHA256 = "4ed5610687b96926d578dcbf312885a91a86044abb69194efdee45107d0d50e2"


def expose_features(*, model):
    """Add one GraphProto.output to the already verified v15 model in memory."""
    # ValueInfoProto for float32 block19_concat[1,128,bh,bw]. The pinned file
    # has a three-byte graph length and ends with a six-byte opset declaration.
    output = (b"\x62\x2d\x0a\x0eblock19_concat\x12\x1b\x0a\x19\x08\x01\x12\x15"
              b"\x0a\x02\x08\x01\x0a\x03\x08\x80\x01\x0a\x04\x12\x02bh\x0a\x04\x12\x02bw")
    length = len(model) - 12 + len(output)
    if not 16384 <= length < 2097152:
        raise ValueError("invalid portrait graph length")
    encoded = bytes((128 | (length & 127), 128 | ((length >> 7) & 127), length >> 14))
    extended = model[:3] + encoded + model[6:-6] + output + model[-6:]
    if hashlib.sha256(extended).hexdigest() != FEATURE_MODEL_SHA256:
        raise ValueError("portrait feature graph identity mismatch")
    return extended


def load_head(*, path):
    head = Path(path) / HEAD_FILE
    if not head.is_symlink() and not head.exists():
        return None
    if head.is_symlink() or not head.is_file():
        raise ValueError("invalid portrait head file")
    with head.open("rb") as handle:
        data = handle.read(HEAD_BYTES + 1)
    if len(data) != HEAD_BYTES or hashlib.sha256(data).hexdigest() != HEAD_SHA256:
        raise ValueError("portrait head identity mismatch")
    return PortraitHead(parameters=np.frombuffer(data, dtype="<f4"))


class PortraitHead:
    def __init__(self, *, parameters):
        self.weights = parameters[:256].reshape(2, 128)
        self.bias = parameters[256:]
        self.active = False

    def accept(self, *, features):
        if features.ndim != 4 or features.shape[:2] != (1, 128):
            raise ValueError("invalid portrait features")
        height, width = features.shape[2:]
        if min(width, height) < 1:
            raise ValueError("invalid portrait feature dimensions")
        # Only inputs near the trained aspect ratio use the presence classifier.
        ratio = height / width * (4 / 7)
        if not .91 <= ratio <= 1.10:
            self.active = True
            return True
        pooled = features[0].mean(axis=(1, 2)) / 64
        background, person = self.weights @ pooled + self.bias
        # Softmax thresholds are .95 on acquisition and .80 while tracking.
        self.active = bool(person - background >= np.log(4 if self.active else 19))
        return self.active
