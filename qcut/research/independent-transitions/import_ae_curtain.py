"""Convert the locally supplied 51-by-51 cloth grid into canonical vertex frames."""

import struct

import numpy as np

from import_ae_vat_texture import read_float_texture, read_serialized


def _atlas(root, name, size):
    atlas = read_float_texture(root, f"AmazingFeature/resource/images/Collection_{name}.exr.texture",
                               size, 512, 512, 3)
    if atlas.min() < 0 or atlas.max() > 1:
        raise ValueError("Invalid curtain atlas values")
    return atlas


def _vertices(root):
    data = read_serialized(root, "AmazingFeature/resource/models/Collection.fbx.model", 616379)
    quads = 51 * 51
    count = quads * 4 * 14
    if struct.unpack_from("<2I", data, 1277) != (24, count):
        raise ValueError("Unexpected curtain vertex layout")
    vertices = np.frombuffer(data, "<f4", count, 1285).reshape(-1, 14)
    start = 1285 + count * 4 + 1129
    if struct.unpack_from("<2I", data, start-8) != (22, quads * 6):
        raise ValueError("Unexpected curtain index buffer")
    indices = np.frombuffer(data, "<u2", quads * 6, start).reshape(-1, 6)
    expected = 4 * np.arange(quads)[:, None] + [0, 1, 2, 0, 2, 3]
    if not np.array_equal(indices, expected) or not np.isfinite(vertices).all():
        raise ValueError("Invalid curtain mesh")
    uv = vertices[:, 10:12]
    grid = np.rint(51 * uv)
    if (not np.allclose(uv * 51, grid, atol=.0001, rtol=0)
            or not np.allclose(vertices[:, [0, 2]], 2 * uv - 1, atol=.00001, rtol=0)
            or np.abs(vertices[:, 1]).max() > .0001 or grid.min() < 0 or grid.max() > 51):
        raise ValueError("Misaligned curtain vertex")
    grid = grid.astype(np.int32)
    cells = grid.reshape(-1, 4, 2)
    if not np.all(cells - cells[:, 1:2] == [[0, 1], [0, 0], [1, 0], [1, 1]]):
        raise ValueError("Invalid curtain winding")
    order = grid[:, 0] + 52 * grid[:, 1]
    first = np.unique(order, return_index=True)[1]
    if first.size != 52 * 52 or np.unique(cells[:, 1], axis=0).shape[0] != quads:
        raise ValueError("Incomplete curtain grid")
    addresses = vertices[:, 12:14] * [512, -512] + [-.5, 511.5]
    if not np.allclose(addresses, addresses[first][order].round(), atol=.0001, rtol=0):
        raise ValueError("Invalid curtain atlas addresses")
    x, y = addresses[first].round().T
    if x.min() < 0 or x.max() >= 512 or y.min() < 0 or y.max()+59 >= 512 or np.any(y % 60):
        raise ValueError("Out-of-bounds curtain addresses")
    return vertices[first, :3], x.astype(np.int32), y.astype(np.int32)


def curtain_frames(root):
    if root is None or root.is_symlink() or root.parent.is_symlink():
        raise ValueError("Expected an unlinked local curtain package")
    base, x, y = _vertices(root)
    frame = y + np.arange(60)[:, None]
    delta = _atlas(root, "vat", 1573598)[frame, x]
    normal = _atlas(root, "vnrm", 1573600)[frame, x] * 2 - 1
    position = base + [-.1, -.2, -.1] + delta * [1.9, .4, .4]
    pose = np.concatenate((position, normal), axis=2).astype("<f4")
    grid = pose.reshape(60, 52, 52, 6)
    normals = np.linalg.norm(grid[..., 3:], axis=-1)
    if (np.any(np.abs(normals - 1) > .01) or np.abs(grid[..., 1]).max() > .3 or
            any(np.max(np.abs(np.diff(grid[..., :3], axis=axis))) > .07 for axis in (1, 2))):
        raise ValueError("Invalid curtain geometry")
    return pose.reshape(60 * 52, 52 * 6).view(np.uint8).reshape(60 * 52, 52 * 6, 4)
