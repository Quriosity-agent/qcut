"""Read bounded vertex animation data from an explicitly selected local package."""

import struct


def read_serialized(root, relative, size):
    if root is None:
        raise ValueError("Vertex animation requires a local source")
    expected = root.resolve(strict=True) / relative
    path = expected.resolve(strict=True)
    if path != expected or not path.is_relative_to(root.resolve()) or not path.is_file():
        raise ValueError("Invalid vertex resource path")
    with path.open("rb") as source:
        payload = source.read(size + 1)
    if len(payload) != size or not payload.startswith(b"%SerializedFormat%@\n"):
        raise ValueError("Unexpected vertex resource layout")
    return payload


def read_float_texture(root, relative, size, width, height, channels):
    import numpy as np

    data = read_serialized(root, relative, size)
    tag = b"floattexture"
    if data.count(tag) != 1 or channels not in (3, 4):
        raise ValueError("Expected a single half-float vertex texture")
    start = data.index(tag) + len(tag)
    length = width * height * channels * 2
    layout = 1 if channels == 3 else 3
    header = struct.pack("<4I", length, width, height, layout)
    if start + len(header) + length != size or data[start:start + len(header)] != header:
        raise ValueError("Unexpected vertex texture dimensions")
    values = np.frombuffer(data, "<f2", offset=start + len(header)).reshape(height, width, channels)
    if not np.isfinite(values).all():
        raise ValueError("Nonfinite vertex texture")
    return values.astype(np.float32)
