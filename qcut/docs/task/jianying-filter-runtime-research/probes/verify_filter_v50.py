"""Verify measured v5.0 activation captures. No independent classifier is assumed."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

from filter_v50_tail import OBSERVED_CLASSIFIERS, decode_classifier, expand_signed_plane

# Name, storage bytes, fraction bits, spatial divisor, channels.
TAIL = (
    ("proj3.0", 1, 4, 4, 16),
    ("up3", 1, 4, 2, 16),
    ("add3", 1, 4, 2, 16),
    ("classifier", 1, 3, 2, 1),
    ("up4", 1, 3, 1, 1),
    ("prob", 4, 0, 1, 1),
)


def record_type(*, metadata):
    if len(metadata) != 158 or any(len(row) != 8 for row in metadata):
        raise ValueError("expected 158 observed layer descriptors")
    if any(int(row[0]) != index for index, row in enumerate(metadata)):
        raise ValueError("missing or shuffled layer descriptors")
    _, name, *values = metadata[0]
    storage, fraction, batch, height, width, channels = map(int, values)
    if name != "data" or (storage, fraction, batch, channels) != (1, 7, 1, 3):
        raise ValueError("expected a signed Q7 BGR input")
    if (height, width) not in {(2 * h, 2 * w) for h, w in OBSERVED_CLASSIFIERS}:
        raise ValueError("unknown input geometry")
    fields = []
    for row, (name, size, bits, scale, channels) in zip(metadata[-6:], TAIL, strict=True):
        shape = (height // scale, width // scale, channels)
        if row[1] != name or tuple(map(int, row[2:])) != (size, bits, 1, *shape):
            raise ValueError(f"unexpected {name} descriptor")
        fields.append((name, "i1" if size == 1 else "<f4", shape))
    return np.dtype(fields)


def verify_capture(*, folder, refreshes):
    if not 1 <= refreshes <= 256:
        raise ValueError("expected 1 to 256 network refreshes")
    raw = (folder / "metadata.json").read_bytes()
    dtype = record_type(metadata=json.loads(raw))
    file = folder / "activations.bin"
    if file.stat().st_size != refreshes * dtype.itemsize:
        raise ValueError("unexpected activation file length")
    counts = {"up3": 0, "up4": 0, "alpha": 0}
    peak = 0.0
    digest = hashlib.sha256()
    with file.open("rb") as stream:
        for _ in range(refreshes):
            data = stream.read(dtype.itemsize)
            digest.update(data)
            record = np.frombuffer(data, dtype=dtype, count=1)[0]
            for source, target in (("proj3.0", "up3"), ("classifier", "up4")):
                computed = expand_signed_plane(plane=record[source])
                if not np.array_equal(computed, record[target]):
                    raise ValueError(f"{target} output mismatch")
                counts[target] += computed.size
            classifier = record["classifier"][:, :, 0]
            alpha = decode_classifier(classifier=classifier)
            ref = record["prob"][:, :, 0]
            if not np.isfinite(ref).all() or np.any((ref < 0) | (ref > 1)):
                raise ValueError("invalid probability")
            if not np.array_equal(alpha, (ref * np.float32(255)).astype(np.uint8)):
                raise ValueError("alpha byte mismatch")
            counts["alpha"] += alpha.size
            logits = record["up4"][:, :, 0].astype(np.float32) / 8
            peak = max(peak, float(np.abs(1 / (1 + np.exp(-logits)) - ref).max()))
    return {
        "boundary": "native-proj3-and-classifier-activations",
        "independentNetwork": False,
        "refreshes": refreshes,
        "matchedElements": counts,
        "maxProbabilityDelta": peak,
        "metadataSha256": hashlib.sha256(raw).hexdigest(),
        "activationsSha256": digest.hexdigest(),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--refreshes", type=int, required=True)
    args = parser.parse_args()
    print(json.dumps(verify_capture(folder=args.folder, refreshes=args.refreshes), indent=2))
