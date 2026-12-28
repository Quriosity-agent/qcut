"""Generate bounded, per-subject contour surfaces for scene-driven face panels."""

import hashlib
from pathlib import Path
import struct

import numpy as np

from body_face_slots import FACE_SLOT_COUNT
from face_shape_assets import load_assets as load_shape
from slimface_mesh import GROUPS, generate_degree_mesh
from slimface_mesh_assets import load_assets as load_mesh
from youtai_assets import load_assets as load_organs

_VERTEX_COUNT = 311
_CAMERA_FLOATS = 228


def _vector(*, data, count):
    tag = struct.pack("<III", 0xcf7a586e, 24, count)
    start = data.find(tag)
    if start < 0 or start + 12 + count * 4 > len(data) or data.find(tag, start + 1) >= 0:
        raise ValueError("missing or repeated panel vector")
    values = np.frombuffer(data, dtype="<f4", count=count, offset=start + 12)
    if not np.isfinite(values).all():
        raise ValueError("invalid panel vector")
    return values.copy()


def scene_controls(*, data):
    weights = _vector(data=data, count=195).reshape(65, 3)
    indices = weights[:, 0]
    if (np.any(indices != np.floor(indices)) or np.any(indices < 0) or np.any(indices >= 106)
            or np.any(np.diff(indices) <= 0) or np.abs(weights[:, 1:]).max() > 5):
        raise ValueError("invalid panel control points")
    degrees = _vector(data=data, count=23)
    if degrees[20] != 2 or np.abs(degrees).max() > 5:
        raise ValueError("unsupported panel controls")
    brow = degrees[22]
    degrees[22] = 0
    return weights, degrees, brow


def contour_vertices(*, points, size, yaw, pitch, mesh, shape, organs, degrees, brow, corners=None):
    result = generate_degree_mesh(points=points, intensity=0, size=size, assets=mesh, degrees=degrees,
                                  shape_assets=shape, organ_assets=organs, jaw_asymmetry=False,
                                  yaw=float(np.clip(np.degrees(yaw), -50, 50)),
                                  pitch=float(np.clip(np.degrees(pitch), 0, 50)))
    if corners is not None:
        from features_geometry import apply_feature_geometry
        apply_feature_geometry(mesh=result, points=points, degrees=degrees, size=size,
                               mesh_assets=mesh, organ_assets=organs, corner_assets=corners,
                               pitch=float(np.clip(np.degrees(pitch), 0, 50)), authored=True)
    vertices = np.empty((_VERTEX_COUNT, 4), dtype="<f4")
    vertices[:, :2] = result["clip_positions"][:_VERTEX_COUNT, :2]
    vertices[:, 2:] = result["texcoords"][:_VERTEX_COUNT]
    # The scene's last control lifts the inner brow supports along the eye normal.
    x, y = (points[77] - points[74]) * np.float32(.25)
    lift = np.array([-y, -x], np.float32) * (np.float32(2 * 1.1079) * brow) / np.asarray(size, np.float32)
    for index, weight in enumerate((1.05, 1, .325, .325, 1, 1.05), 189):
        vertices[index, :2] += lift * np.float32(weight)
    if not np.isfinite(vertices).all():
        raise ValueError("invalid panel surface")
    return vertices


def prepare_panel_mesh(*, root, flags, slots=FACE_SLOT_COUNT, layout="panel"):
    if layout not in ("panel", "makeup", "booth"):
        raise ValueError("invalid contour layout")
    if slots not in (1, FACE_SLOT_COUNT):
        raise ValueError("invalid panel slot count")
    key = "--panel-mesh"
    if flags.count(key) != 1 or flags.index(key) != len(flags) - 3:
        raise ValueError("expected one panel scene and digest")
    path = Path(flags[-2])
    if not path.is_absolute() or path.is_symlink() or not path.is_file() or path.stat().st_size > 4 * 1024 * 1024:
        raise ValueError("invalid panel scene path")
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != flags[-1]:
        raise ValueError("panel scene identity mismatch")
    weights, degrees, brow = scene_controls(data=data)
    mesh = load_mesh(path=root / "slimface-mesh-v1.npz")
    mesh["weights"] = weights
    shape = load_shape(path=root / "face-shape-v1.npz")
    organs = load_organs(path=root / "youtai-v1.npz")

    corners = None
    if slots == 1 or layout != "panel":
        from features_assets import load_assets as load_corners
        corners = load_corners(path=root / "features-corners-v1.npz")

    def encode(*, packed, width, height):
        faces = np.frombuffer(packed, "<f4").reshape(slots, _CAMERA_FLOATS)
        vertices = np.zeros((slots, _VERTEX_COUNT, 4), "<f4")
        for slot, row in enumerate(faces):
            if not row[0]:
                continue
            vertices[slot] = contour_vertices(
                points=row[1:213].reshape(106, 2), size=(width, height), yaw=row[213], pitch=row[214],
                mesh=mesh, shape=shape, organs=organs, degrees=degrees, brow=brow, corners=corners)
            if layout == "booth":
                # Both photo booths bind the eye group to the top-left texel before liquify.
                start, end = GROUPS["eyes"]
                vertices[slot, start:end] = (-1, 1, 0, 1)
        return vertices.tobytes()

    return encode
