"""Private display calibration and temporal reconstruction of the 248-vertex surface."""
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path

import numpy as np

from alignment_temporal import BaseState, FilterState, initialize, update
from lip_assets import load_assets
from eye_support import eye_mesh
from makeup_geometry import original_pixels, working_mesh

CALIBRATION = "effect-mesh-v1.bin"
DIGEST = "f9371c2ad9d8d9da3a411f398cba5ea6ea57f25bd366cec1ed3f95507d8e4adf"
# The 248-point topology takes its mouth from the primary spline. Only the last
# 70 residuals enter its brow and eyelid arcs.
ARCS = (0, 7, 13, 20, 26, 37, 48, 59, 70)


def calibration(*, folder):
    root = Path(folder)
    file = root / CALIBRATION
    if (not root.is_absolute() or root.is_symlink() or not root.is_dir() or file.is_symlink()
            or not file.is_file() or file.stat().st_size != 134 * 8):
        raise ValueError("invalid effect mesh calibration")
    data = file.read_bytes()
    if sha256(data).hexdigest() != DIGEST:
        raise ValueError("effect mesh calibration identity mismatch")
    return np.frombuffer(data, "<f4").reshape(134, 2)


@dataclass(frozen=True)
class MeshState:
    primary: BaseState
    features: FilterState
    vertices: np.ndarray | None = None
    seed: np.ndarray | None = None
    eyelids: np.ndarray | None = None
    pupils: np.ndarray | None = None


def seed_mesh(*, primary, size, seed=None):
    # Slot reuse preserves the last uncorrected arcs, but resets their velocity.
    if seed is None:
        seed = np.zeros((70, 2), np.float32)
    if not isinstance(seed, np.ndarray) or seed.shape != (70, 2):
        raise ValueError("invalid mesh seed")
    features = initialize(points=seed, width=size[0], height=size[1],
                          escale=1, alpha=float(np.float32(.2)))
    return MeshState(primary=primary, features=features)


def filter_arcs(*, state, points, size):
    current, next_state = update(state=state, points=points, optimized=False)
    output = current.copy()
    threshold = np.float32(min(size) / 360)
    # An arc shares its two axis weights. The unclamped result drives the next update.
    for start, end in zip(ARCS, ARCS[1:]):
        old = state.current[start:end]
        part = current[start:end]
        delta = np.mean(np.abs(part - old), axis=0)
        if np.all(delta < threshold):
            weight = delta / threshold
            output[start:end] = part * weight + old * (np.float32(1) - weight)
    return output, next_state


class MeshModel:
    def __init__(self, *, root, folder, detail, image_size, eyes=False, makeup=False, iris=None):
        self.iris = iris
        self.makeup = makeup
        self.offsets = calibration(folder=folder)
        self.assets = None if eyes else load_assets(path=root / "lip-v1.npz")
        self.detail = detail
        self.image_size = image_size

    def refine(self, *, frame, primary, state):
        size = frame.shape[1], frame.shape[0]
        history, published, base, (display, seed) = self.detail.predict(
            frame=frame, primary=primary, state=state.primary, mesh_offsets=self.offsets)
        display[170:], features = filter_arcs(state=state.features, points=display[170:], size=size)
        pixels = original_pixels(points=display, algorithm_size=size, image_size=self.image_size)
        vertices = (eye_mesh(points=pixels) if self.assets is None else
                    working_mesh(points=pixels, assets=self.assets))
        pupils = None
        if self.iris is not None:
            pupils = self.iris(frame=frame, primary=primary, history=history, pixels=pixels,
                               part_mean=self.detail.part, image_size=self.image_size)
        return history, published, MeshState(primary=base, features=features, vertices=vertices, seed=seed,
                                              eyelids=eye_mesh(points=pixels) if self.makeup else None,
                                              pupils=pupils)


def _vertices(*, subject, count):
    points = subject["vertices"]
    if (not isinstance(points, np.ndarray) or points.shape != (count, 2) or points.dtype != np.float32
            or not np.isfinite(points).all() or np.max(np.abs(points)) > 65536):
        raise ValueError("invalid effect mesh coordinates")
    return points.ravel()


def _surface_packet(*, subjects, vertices):
    from body_face_slots import FACE_SLOT_COUNT

    count = len(subjects) if subjects else 0
    if count > FACE_SLOT_COUNT:
        raise ValueError("too many effect surfaces")
    stride = vertices * 2
    row = np.zeros(1 + FACE_SLOT_COUNT * stride, dtype="<f4")
    row[0] = count
    for index in range(count):
        start = 1 + index * stride
        row[start:start + stride] = _vertices(subject=subjects[index], count=vertices)
    return row.tobytes()


def eye_packet(subjects):
    return _surface_packet(subjects=subjects, vertices=174)


def crowd_packet(subjects):
    return _surface_packet(subjects=subjects, vertices=248)


def makeup_packet(subjects):
    masks = crowd_packet(subjects)
    eyes = [{"vertices": s["eyelids"]} for s in subjects or []]
    return masks + eye_packet(eyes)


def mesh_packet(subjects):
    row = np.zeros(497, dtype="<f4")
    if subjects:
        # The tint material draws only the first published face.
        row[0] = 1
        row[1:] = _vertices(subject=subjects[0], count=248)
    return row.tobytes()
