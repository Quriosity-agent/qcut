"""Convert axis-aligned VAT quads to bounded panel tracks at local import."""

import struct

import numpy as np


def _resource(root, name):
    if root is None:
        raise ValueError("Panel animation requires local geometry")
    path = (root / name).resolve(strict=True)
    package = root.parent.parent.resolve(strict=True)
    if path != package / "AmazingFeature/resource" / name or not path.is_file():
        raise ValueError("Invalid panel resource path")
    with path.open("rb") as source:
        data = source.read(65537)
    if len(data) > 65536 or not data.startswith(b"%SerializedFormat%@\n"):
        raise ValueError("Invalid panel resource")
    return data


def _positions(root, bounds):
    data = _resource(root, "images/Collection_vat.exr.texture")
    tag = b"floattexture"
    if data.count(tag) != 1:
        raise ValueError("Missing or ambiguous position atlas")
    start = data.index(tag) + len(tag)
    if start + 16 >= len(data):
        raise ValueError("Missing position atlas")
    size, width, height, depth = struct.unpack_from("<4I", data, start)
    if (width not in (16, 24) or height != 180 or depth != 1 or
            size != width * height * 6 or start + 16 + size != len(data)):
        raise ValueError("Invalid position atlas dimensions")
    atlas = np.frombuffer(data, "<f2", offset=start+16).reshape(height, width, 3)
    mesh = _resource(root, "models/Collection.fbx.model")
    # This model revision has a single vertex buffer, 14 floats per vertex.
    offset = 1285
    if (len(mesh) < offset + width * 56 or
            struct.unpack_from("<2I", mesh, offset-8) != (24, width * 14)):
        raise ValueError("Invalid panel vertex layout")
    vertices = np.frombuffer(mesh, "<f4", width*14, offset).reshape(width, 14)
    if not np.isfinite(vertices).all() or not np.isfinite(atlas).all():
        raise ValueError("Non-finite panel coordinates")
    columns = vertices[:, 12].astype(np.float64) * width - .5
    if not np.allclose(np.sort(columns), np.arange(width), atol=1e-5):
        raise ValueError("Invalid panel vertex addresses")
    shift = atlas[:, np.rint(columns).astype(int)].astype(np.float32)
    poses = vertices[:, :3] + bounds[0] + shift * (bounds[1] - bounds[0])
    return poses.reshape(height, -1, 4, 3), vertices.reshape(-1, 4, 14)


def write_panels(stream, line, root, bounds):
    poses, vertices = _positions(root, np.asarray(bounds, np.float32))
    low, high = poses.min(axis=2), poses.max(axis=2)
    signs = vertices[:, :1, 5]
    uv = vertices[:, :, 10:12]
    corners = low[:, :, None, :2] + (high - low)[:, :, None, :2] * uv
    if (not np.allclose(np.abs(signs), 1) or not np.allclose(vertices[:, :, 5], signs)
            or not np.isin(uv, [0, 1]).all()
            or any(len(np.unique(face, axis=0)) != 4 for face in uv)
            or not np.allclose(poses[..., :2], corners, rtol=0, atol=1e-5)
            or np.any(low[:, :, 2] != high[:, :, 2])
            or np.any(low[:, :, 2] > 1.5) or np.any(np.abs(poses) > 32)
            or np.any((high-low)[:, :, :2] < .01)):
        raise ValueError("Expected planar panels with full-frame UVs")
    line(stream, *poses.shape[:2])
    for i in range(len(poses)):
        for j in range(len(vertices)):
            line(stream, int(signs[j, 0] < 0), *low[i, j].tolist(), *high[i, j, :2].tolist())
