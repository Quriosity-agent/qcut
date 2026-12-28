"""Timeline fitting for a single textured face. Uses only managed landmark and basis assets."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import sys

import numpy as np

from effect_face_worker import managed_face_root, reader, serve, validate_size
from body_face_slots import FACE_SLOT_COUNT
from effect_mesh import crowd_packet
from mouth_state import mouth_texture
from facefitting1256_geometry import landmark_basis
from facefitting1256_solver import classical_camera, fit_frame
from facefitting_pose import rodrigues
from facefitting_solver import _initial_pose, _rotation_vector

ASSET = "classical-fitting-v1.npz"
SHA256 = "6292792dc7c4550efeaadc32125df25bd3b36281e74e5d95a9e147fa3457c4c3"
VERTICES = 1463
F = np.float32


def load_basis(*, folder, expression=False):
    root = Path(folder)
    asset = root / ("effect-expression-v1.npz" if expression else ASSET)
    expected = "1679af10299c0aa6bc1785b0289d361e62679d4e5f001efe83098af5bf2bb2d1" if expression else SHA256
    size = 467916 if expression else 525692
    if (not root.is_absolute() or root.is_symlink() or not root.is_dir()
            or asset.is_symlink() or not asset.is_file() or asset.stat().st_size != size):
        raise ValueError("invalid effect fitting asset")
    data = asset.read_bytes()
    if sha256(data).hexdigest() != expected:
        raise ValueError("effect fitting asset integrity mismatch")
    with np.load(BytesIO(data), allow_pickle=False) as archive:
        model = {name: archive[name] for name in ("basis", "indices", "priors", "weights", "triangles")}
        model["contours"] = [archive[f"contour_{i:02}"] for i in range(21)]
    return model


def initial_state(*, model, neutral, points, size):
    seed = np.array([0., 0., 0., 0., 0., 1.])
    basis = landmark_basis(model=model, coefficients=neutral, pose=seed)
    target = points[model["indices"][1:1+len(model["weights"])]].astype(np.float64)
    target[:, 1] = size[1] - target[:, 1]
    rotation, translation = _initial_pose(vertices=basis[0].astype(np.float64), target=target,
                                          camera=classical_camera(size=size).astype(np.float64))
    pose = F(np.r_[_rotation_vector(matrix=rotation), translation]).astype(np.float64)
    return neutral.copy(), pose


def fitted_projection(*, pose, size):
    transform = np.eye(4, dtype=F)
    transform[:3, :3] = rodrigues(vector=pose[:3]).astype(F)
    transform[:3, 3] = pose[3:]
    transform[:2] *= -1
    focal = 1.9988246 * max(size)
    projection = np.array([[focal / size[0], 0, 0, 0], [0, focal / size[1], 0, 0],
                           [0, 0, -1.00020002, -.200020002], [0, 0, -1, 0]], dtype=F)
    return projection @ transform


def project_surface(*, vertices, pose, size):
    mvp = fitted_projection(pose=pose, size=size)
    clip = vertices @ mvp[:, :3].T + mvp[:, 3]
    if (clip.shape not in ((VERTICES, 4), (1427, 4)) or not np.isfinite(clip).all()
            or np.max(np.abs(clip)) > 65536 or np.any(clip[:, 3] <= 0)):
        raise ValueError("invalid fitted face projection")
    return clip


class FittedSurface:
    def __init__(self, *, detect, model):
        self.detect = detect
        self.model = model
        modes = len(model["basis"]) if model and "basis" in model else 70
        self.neutral = np.r_[F(1), np.zeros(modes - 1, F)]
        self.state = None
        self.opened = {}
        self.empty = crowd_packet(None) + bytes((FACE_SLOT_COUNT + VERTICES * 4) * 4)

    def reset(self):
        self.state = None
        self.opened.clear()
        self.detect.reset()

    def solve(self, *, subject):
        points = subject["camera_points"]
        size = subject["algorithm_size"]
        key = (subject["identifier"], size)
        if (points.shape != (106, 2) or points.dtype != F or not np.isfinite(points).all()
                or np.max(np.abs(points)) > 65536 or np.linalg.matrix_rank(points - points.mean(axis=0)) < 2):
            raise ValueError("invalid fitting points")
        if self.state is not None and self.state[0] == key:
            _, coefficients, pose = self.state
        else:
            coefficients, pose = initial_state(model=self.model, neutral=self.neutral, points=points, size=size)
        # The silhouette follows the previous camera, using the neutral surface for visibility.
        support = landmark_basis(model=self.model, coefficients=self.neutral, pose=pose)
        coefficients, pose, _ = fit_frame(model=self.model, basis=support, points=points,
                                          coefficients=coefficients, pose=pose, size=size)
        vertices = (coefficients @ self.model["basis"].reshape(len(coefficients), -1)).reshape(-1, 3)
        clip = project_surface(vertices=vertices, pose=pose, size=size)
        self.state = key, coefficients, pose
        return clip.astype("<f4", copy=False).tobytes()

    def mouth_packet(self, *, subjects):
        flags = np.zeros(FACE_SLOT_COUNT, "<f4")
        active = {}
        for index, subject in enumerate(subjects):
            key = subject["identifier"]
            previous = self.opened.get(key, True)
            try:
                opened = mouth_texture(positions=subject["vertices"], previous_open=previous)["open"]
            except ValueError:
                opened = previous
            active[key] = opened
            flags[index] = opened
        self.opened = active
        return flags.tobytes()

    def __call__(self, *, rgba):
        subjects = self.detect(rgba=rgba)
        if not subjects:
            self.state = None
            self.opened.clear()
            return self.empty
        encoded = crowd_packet(subjects) + self.mouth_packet(subjects=subjects)
        try:
            with np.errstate(invalid="ignore", over="ignore", divide="ignore"):
                surface = self.solve(subject=subjects[0])
        except (ValueError, np.linalg.LinAlgError):
            self.state = None
            return self.empty
        return self.encode_surface(subjects=subjects, encoded=encoded, surface=surface)

    def encode_surface(self, *, subjects, encoded, surface):
        return encoded + surface


def run(*, arguments, source, sink):
    flags = arguments[3:]
    if len(flags) != 9 or flags[:2] != ["--managed-frames", "--detail-models"] or flags[3::2] != [
            "--effect-models", "--mesh-models", "--fitting-models"]:
        raise ValueError("invalid effect fitting capture")
    width, height = map(int, arguments[:2])
    validate_size(width, height)
    model = load_basis(folder=flags[8])
    detect = reader(root=Path(arguments[2]), width=width, height=height, timeline=True, lumi=True,
                    multi_face=True, model_root=managed_face_root(flags=flags),
                    detail_root=flags[2], mesh_root=flags[6])
    return serve(source=source, sink=sink, width=width, height=height,
                 detect=FittedSurface(detect=detect, model=model), lumi=True, multi_face=True,
                 managed=True, encode=bytes)


if __name__ == "__main__":
    run(arguments=sys.argv[1:], source=sys.stdin.buffer, sink=sys.stdout.buffer)
