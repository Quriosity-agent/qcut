"""Primary face fitting for materials that need projected positions, normals and depth."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import sys
from types import SimpleNamespace

import numpy as np

from effect_face_worker import managed_face_root, reader, serve, validate_size
from facefitting_input import prepare_input
from facefitting_model import sigmoid
from facefitting_output import map_output
from facefitting_pose import rodrigues
from facefitting_solver import solve


ASSET = "dense-fitting-v1.npz"
SHA256 = "4d2dd9b83564386d166c77d85b31f98d078e03ae72090f00d882080885ff543a"
VERTICES = 1834
EMPTY = bytes(VERTICES * 8 * 4)


def load_dense(*, folder):
    root = Path(folder)
    asset = root / ASSET
    if (not root.is_absolute() or root.is_symlink() or not root.is_dir()
            or asset.is_symlink() or not asset.is_file() or asset.stat().st_size != 2820413):
        raise ValueError("invalid dense fitting asset")
    data = asset.read_bytes()
    if sha256(data).hexdigest() != SHA256:
        raise ValueError("dense fitting asset integrity mismatch")
    with np.load(BytesIO(data), allow_pickle=False) as archive:
        basis = archive["basis"]
        return SimpleNamespace(
            mean=archive["mean"], basis=basis, landmark_basis=basis[:, -221:],
            point_weights=archive["point_weights"], coefficient_weights=archive["coefficient_weights"],
            triangles=archive["triangles"],
            layers=[(archive[f"weight{i}"], archive[f"bias{i}"]) for i in range(3)],
        )


def dense_landmarks(*, model, points):
    if (points.shape != (106, 2) or points.dtype != np.float32
            or np.max(np.abs(points)) > 65536 or not np.isfinite(points).all()
            or np.linalg.matrix_rank(points - points.mean(axis=0)) < 2):
        raise ValueError("invalid dense fitting points")
    prepared = prepare_input(points=points, mean=model.mean)
    values = prepared["input"]
    for index, (weights, bias) in enumerate(model.layers):
        values = np.einsum("ji,ni->nj", weights, values) + bias
        if not np.isfinite(values).all():
            raise ValueError("invalid dense fitting activations")
        if index < 2:
            values = np.maximum(values, 0)
    output = sigmoid(values=values) * np.float32(256)
    # The effect camera addresses the centers of the 256 canonical texels.
    return map_output(values=output + np.float32(0.5), matrix=prepared["matrix"])["image_points"]


def unit(*, vectors):
    length = np.linalg.norm(vectors, axis=1, keepdims=True)
    return vectors / np.maximum(length, 1e-8)


def vertex_normals(*, vertices, triangles):
    # Each adjacent face contributes equally even along the narrow eyelid triangles.
    a, b, c = vertices[triangles].transpose(1, 0, 2)
    normals = unit(vectors=np.cross(b - a, c - a))
    result = np.zeros_like(vertices)
    for indices in triangles.T:
        np.add.at(result, indices, normals)
    return unit(vectors=result)


def dense_packet(*, vertices, pose, triangles, size):
    rotation = rodrigues(vector=pose[:3])
    rotation[:2] *= -1
    world = np.einsum("ij,kj->ki", rotation, vertices) + pose[3:] * [-1, -1, 1]
    width, height = size
    surface = np.empty((VERTICES, 8), dtype="<f4")
    surface[:, 0] = world[:, 0] * (2 * height / width)
    surface[:, 1] = world[:, 1] * 2
    surface[:, 2] = (-1001 * world[:, 2] - 2000) / 999
    surface[:, 3] = -world[:, 2]
    normals = vertex_normals(vertices=vertices, triangles=triangles)
    surface[:, 4:7] = np.einsum("ij,kj->ki", rotation, normals)
    depth = vertices[:, 2]
    span = np.ptp(depth)
    if not span > 1e-8:
        raise ValueError("empty face depth")
    surface[:, 7] = (depth - depth.min()) / span
    if (not np.isfinite(surface).all() or np.max(np.abs(surface)) > 65536
            or np.any(surface[:, 3] <= 0)):
        raise ValueError("invalid dense projection")
    return surface.tobytes()


class DenseCapture:
    def __init__(self, *, detect, model, eyes=False):
        self.detect = detect
        self.model = model
        self.eye_packet = None
        if eyes:
            from effect_mesh import eye_packet
            self.eye_packet = eye_packet
        self.empty = EMPTY + (self.eye_packet(None) if eyes else b"")

    def reset(self):
        self.detect.reset()

    def __call__(self, *, rgba):
        subjects = self.detect(rgba=rgba)
        if not subjects:
            return self.empty
        subject = subjects[0]
        size = subject["algorithm_size"]
        try:
            with np.errstate(invalid="ignore", over="ignore", divide="ignore"):
                target = dense_landmarks(model=self.model, points=subject["camera_points"])
                fitted = solve(model=self.model, points=target, size=size)
                packet = dense_packet(vertices=fitted["vertices"], pose=fitted["pose"],
                                      triangles=self.model.triangles, size=size)
                return packet + self.eye_packet(subjects) if self.eye_packet else packet
        except (ValueError, np.linalg.LinAlgError):
            return self.empty


def run(*, arguments, source, sink):
    flags = arguments[3:]
    eyes = len(flags) == 10
    if (len(flags) not in (7, 10) or flags[:2] != ["--managed-frames", "--detail-models"]
            or flags[3] != "--effect-models" or flags[-2] != "--dense-models"
            or eyes and (flags[5] != "--mesh-models" or flags[7] != "--eye-surface")):
        raise ValueError("invalid dense fitting capture")
    width, height = map(int, arguments[:2])
    validate_size(width, height)
    model = load_dense(folder=flags[-1])
    detect = reader(root=Path(arguments[2]), width=width, height=height, timeline=True, lumi=True,
                    multi_face=True, model_root=managed_face_root(flags=flags), detail_root=flags[2],
                    mesh_root=flags[6] if eyes else None, eyes=eyes)
    return serve(source=source, sink=sink, width=width, height=height,
                 detect=DenseCapture(detect=detect, model=model, eyes=eyes), lumi=True, multi_face=True,
                 managed=True, encode=bytes)


if __name__ == "__main__":
    run(arguments=sys.argv[1:], source=sys.stdin.buffer, sink=sys.stdout.buffer)
