"""Video Extra256 refinement. The corrected display coordinates never drive the next crop."""
import hashlib
from pathlib import Path

import numpy as np

from alignment_decode import map_affine
from alignment_sampling import signed_input
from alignment_transform import fit
from body_face_metadata import rectangle
from extra_assets import load_assets
from extra_geometry import map_points, part_projection
from extra_sampling import update_extra
from independent_session_cache import cpu_session

MODEL_FILENAME = "effect-detail-v1.onnx"
MODEL_SHA256 = "5585b4a5f8b7f8e6358ad1a5ef92d0d3cdda67d8603475bb7dd529c3646f8b3f"


def project(*, points, forward, inverse, offsets=None):
    target = map_affine(points=points, inverse=forward)
    if offsets is not None:
        target -= offsets
    return map_affine(points=target, inverse=inverse)


def detail_packet(subjects):
    from effect_focus import focus_packet

    # Clamp the near edges only when publishing a rectangle. The tracker needs off-canvas points.
    return focus_packet([(rectangle(np.maximum(face["camera_points"], 0), face["algorithm_size"]), 0)
                         for face in subjects or ()])


class DetailModel:
    def __init__(self, *, root, folder):
        directory = Path(folder)
        model = directory / MODEL_FILENAME
        if (not directory.is_absolute() or directory.is_symlink() or not directory.is_dir()
                or model.is_symlink() or not model.is_file() or model.stat().st_size != 2728010):
            raise ValueError("invalid effect detail model")
        data = model.read_bytes()
        if hashlib.sha256(data).hexdigest() != MODEL_SHA256:
            raise ValueError("effect detail model identity mismatch")
        means = load_assets(path=root / "extra-means-v1.npz")
        self.part = means["part"]
        self.means = means["extra"]
        self.target = self.means[:106]
        self.session = cpu_session(data=data, optimize=True)

    def refine(self, *, frame, primary, state):
        history, published, state, _ = self.predict(frame=frame, primary=primary, state=state)
        return history, published, state

    def predict(self, *, frame, primary, state, mesh_offsets=None):
        source, part, restore = part_projection(primary=primary, part_mean=self.part)
        forward, inverse = fit(source=source, target=self.target)
        tensor = signed_input(frame=frame, forward=forward, size=(256, 256), profile="ordinary")
        raw, offsets = self.session.run(["fc", "offsets"], {"data": tensor})
        if (raw.shape != (1, 1, 1, 480) or raw.dtype != np.float32 or not np.isfinite(raw).all()
                or offsets.shape != (106, 2) or offsets.dtype != np.float32 or not np.isfinite(offsets).all()):
            raise ValueError("invalid Extra256 head or offsets")
        if mesh_offsets is None:
            decoded = raw.reshape(240, 2)[:106] + self.target
            points = map_affine(points=decoded, inverse=inverse)
            history = project(points=points, forward=part, inverse=restore)
            dense = None
        else:
            dense = raw.reshape(240, 2) + self.means
            for transform in (inverse, part, restore):
                dense = map_points(points=dense, matrix=transform)
            history = dense[:106].copy()
        display, undo = fit(source=history, target=self.target)
        if dense is None:
            corrected = project(points=history, forward=display, inverse=undo, offsets=offsets)
        else:
            seed = dense[170:].copy()
            dense = map_points(points=dense, matrix=display)
            dense[:106] -= offsets
            dense[106:] -= mesh_offsets
            dense = map_points(points=dense, matrix=undo)
            corrected = dense[:106]
        published, state = update_extra(points=corrected, state=state)
        if dense is None:
            return history, published, state, None
        dense[:106] = published
        return history, published, state, (dense, seed)
