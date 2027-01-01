"""Optional local UV coordinates for the shared LumiWarp plane."""

import struct

# Both packages reference the same mesh. Do not interpret other mesh formats.
_PLATES = {
    "ae-wave-blur": ("7628433776200142105", "5fccfea14ae04ad513185fa97ba181c3", "inflate"),
    "ae-swipe-open": ("7617028996387228990", "10dba108ec7358e5da62b4983cbb6ead", "fisheye"),
}
_SIZE = 473308
_COLUMNS, _ROWS = 102, 52
_COUNT, _STRIDE, _OFFSET = 6401, 16, 222


def decode_warp_uv(data):
    import numpy as np

    if (len(data) != _SIZE or not data.startswith(b"%SerializedFormat%@\n")
            or struct.unpack_from("<I", data, 20)[0] != 2
            or data[108:113] != b"Plane"
            or struct.unpack_from("<I", data, _OFFSET - 4)[0] != _COUNT * _STRIDE):
        raise ValueError("Unexpected warp mesh layout")
    vertices = np.frombuffer(data, "<f4", _COUNT * _STRIDE, _OFFSET).reshape(_COUNT, _STRIDE)
    if not np.isfinite(vertices).all():
        raise ValueError("Non-finite warp vertex")
    # Native positions and V run bottom-up. Assign by position, not file order.
    x = (vertices[:, 0] + 1) * ((_COLUMNS - 1) / 2)
    y = (1 - vertices[:, 1]) * ((_ROWS - 1) / 2)
    i, j = np.rint(x), np.rint(y)
    if not (np.all(np.abs(x - i) < 1e-4) and np.all(np.abs(y - j) < 1e-4)
            and np.all((0 <= i) & (i < _COLUMNS)) and np.all((0 <= j) & (j < _ROWS))):
        raise ValueError("Invalid warp mesh coordinates")
    uv = vertices[:, 3:5].copy()
    if not np.all((0 <= uv) & (uv <= 1)):
        raise ValueError("Invalid warp texture coordinates")
    uv[:, 1] = 1 - uv[:, 1]
    if (np.any(np.abs(uv[:, 0] - i / (_COLUMNS - 1)) > .00025)
            or np.any(np.abs(uv[:, 1] - j / (_ROWS - 1)) > .00025)):
        raise ValueError("Warp texture does not match the inset plane")
    indices = j.astype(int) * _COLUMNS + i.astype(int)
    order, first = np.unique(indices, return_index=True)
    if len(order) != _ROWS * _COLUMNS:
        raise ValueError("Incomplete warp mesh")
    # Split vertices at seams may repeat, but must address the same texel.
    if not np.array_equal(vertices[first[indices], :5], vertices[:, :5]):
        raise ValueError("Conflicting duplicate warp vertices")
    return uv[first].astype("<f4").view("u1").reshape(_ROWS, 2 * _COLUMNS, 4)


def write_warp_uv(stream, package, recipe, *, write_texture):
    spec = _PLATES.get(recipe["id"])
    if not spec or package is None or not package.is_dir():
        return
    resource, version, op = spec
    if ((recipe["resourceId"], recipe["packageHash"]) != (resource, version)
            or not any(node["op"] == op for node in recipe["graph"])):
        return
    path = package.resolve(strict=True) / "AmazingFeature/effects/LumiWarp/mesh/plane.mesh"
    if not path.exists():
        return
    if path.resolve(strict=True) != path or not path.is_file() or path.stat().st_size != _SIZE:
        raise ValueError("Invalid warp mesh path or size")
    write_texture(stream, [decode_warp_uv(path.read_bytes())])
