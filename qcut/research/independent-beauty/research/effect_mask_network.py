"""Load a managed fixed-point texture graph after verifying the complete package."""
import hashlib
import io
import re

import numpy as np

from body_espresso_fixed import prepare_network


def checked_model(*, path, name, size, digest):
    if path.name != name or path.is_symlink() or not path.is_file() or path.stat().st_size != size:
        raise ValueError(f"missing mask network {name}")
    with path.open("rb") as stream:
        data = stream.read(size + 1)
    if len(data) != size or hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("invalid mask network content")
    return data


def load_mask_network(*, path, name, size, digest, width, height):
    data = checked_model(path=path, name=name, size=size, digest=digest)
    with np.load(io.BytesIO(data), allow_pickle=False) as pack:
        text = pack["structure"].tobytes().decode("utf8")
        arena = pack["parameters"].tobytes()
    text, count = re.subn(r"(?m)^DataV2 data 1 \d+ \d+ ", f"DataV2 data 1 {height} {width} ", text)
    if count != 1:
        raise ValueError("expected one mask graph input")
    return prepare_network(text=text, arena=arena)
