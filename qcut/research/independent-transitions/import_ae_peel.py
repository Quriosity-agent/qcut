"""Decode a pinned fluid mesh into independently seekable triangle poses."""

import struct

import numpy as np

from import_ae_vat_texture import read_float_texture, read_serialized

FOLDER = "AmazingFeature/effects/LumiVAT"
TRIANGLES = 3178
POSES = 83
ROWS_PER_POSE = 10
LOOKUP_HEIGHT = POSES * ROWS_PER_POSE


def _addresses(package):
    data = read_serialized(package, f"{FOLDER}/model/disintegrate_mesh.model", 554799)
    # Two extra triangles store the model bounds and never enter the mesh.
    count = TRIANGLES * 3 + 6
    if struct.unpack_from("<I", data, 217)[0] != count * 14:
        raise ValueError("Unexpected peel vertex count")
    vertices = np.frombuffer(data, "<f4", count * 14, offset=221).reshape(count, 14)[:-6]
    order = np.frombuffer(data, "<u2", count, offset=221 + count * 56 + 1129)
    if not np.array_equal(order, np.arange(count)) or not np.all(vertices[:, 3:6] == [0, 1, 0]):
        raise ValueError("Unexpected peel triangle layout")
    uv = vertices[:, 10:12]
    if not np.isfinite(uv).all() or np.any((uv < 0) | (uv > 1)):
        raise ValueError("Invalid peel lookup coordinates")
    column = (uv[:, 0] * 1024).astype(np.int32)
    row = ((1 - uv[:, 1]) * LOOKUP_HEIGHT).astype(np.int32)
    if (column >= 1024).any() or (row >= ROWS_PER_POSE).any() or len(np.unique(row * 1024 + column)) != len(row):
        raise ValueError("Invalid peel lookup footprint")
    return column, row


def peel_frames(package):
    def field(name, size, w=512, h=179, channels=4):
        return read_float_texture(package, f"{FOLDER}/texture/disintegrate_{name}.texture",
                                  size, w, h, channels)

    column, row = _addresses(package)
    table = field("lookup", 6800104, 1024, LOOKUP_HEIGHT)
    position = field("pos", 550626, channels=3)
    rotation = field("rot", 733922)
    color = field("col", 733922)
    for frame in range(POSES):
        # Each pair encodes a coarse coordinate followed by its sub-texel residual.
        packed = table[frame * ROWS_PER_POSE + row, column]
        uv = packed[:, ::2] + packed[:, 1::2] / 255
        if np.any((uv < 0) | (uv >= 1)):
            raise ValueError("Peel vertex outside the position atlas")
        x, y = (uv * [512, 179]).astype(np.int32).T
        points = position[y, x]
        points[:, 0] *= -1
        q = rotation[y, x]
        up = np.zeros_like(points)
        up[:, 1] = 1
        axis = q[:, :3]
        normals = up + 2 * np.cross(axis, np.cross(axis, up) + up * q[:, 3:])
        length = np.linalg.norm(normals, axis=1, keepdims=True)
        if np.any(length < 1e-6):
            raise ValueError("Degenerate peel normal")
        pose = np.hstack((points, normals / length, color[y, x, :2])).astype("<f4")
        if not np.isfinite(pose).all() or np.any(np.abs(pose) >= 4):
            raise ValueError("Out-of-range peel vertex")
        yield pose.view(np.uint8).reshape(TRIANGLES, 24, 4)
