"""Run the managed iris head against the same tracked crop as the effect mesh."""
import numpy as np

from affine_linear import sample_bgr
from contacts_geometry import pupil_mesh
from alignment_decode import map_affine
from extra_geometry import part_projection
from iris_assets import load_mean
from iris_geometry import decode_pupil, eye_crop
from iris_infer import IrisHeads

F = np.float32


class EffectIris:
    def __init__(self, *, root):
        model = root / "face-iris-48.onnx"
        mean = root / "iris-mean-v1.npy"
        if any(path.is_symlink() or not path.is_file() for path in (model, mean)):
            raise ValueError("missing managed iris assets")
        self.mean = load_mean(path=mean)
        self.model = IrisHeads(model=model)

    def __call__(self, *, frame, primary, history, pixels, part_mean, image_size):
        _, forward, inverse = part_projection(primary=primary, part_mean=part_mean)
        part = map_affine(points=history, inverse=forward)
        height, width = frame.shape[:2]
        pupil = np.empty((40, 2), F)
        for mirrored, indices in ((False, [52, 55]), (True, [58, 61])):
            crop = eye_crop(controls=part[indices], stage2_forward=forward, mirrored=mirrored)
            bgr = sample_bgr(frame=frame, forward=crop["forward"], size=(48, 48))
            points = decode_pupil(raw=self.model.infer(bgr=bgr), mean=self.mean, crop=crop,
                                  stage2_inverse=inverse, mirrored=mirrored)
            eye = pupil[20:] if mirrored else pupil[:20]
            eye[:, 0] = points[:, 0] * F(1 / width) * F(image_size[0])
            eye[:, 1] = F(image_size[1]) - (F(height) - points[:, 1]) * F(1 / height) * F(image_size[1])
        return pupil_mesh(extra=pixels, pupil=pupil)


def pupil_packet(subjects):
    from body_face_slots import FACE_SLOT_COUNT

    row = np.zeros((FACE_SLOT_COUNT, 78, 3), dtype="<f4")
    if subjects and len(subjects) > FACE_SLOT_COUNT:
        raise ValueError("too many pupil surfaces")
    for index, subject in enumerate(subjects or []):
        mesh = subject["pupils"]
        if (not isinstance(mesh, np.ndarray) or mesh.shape != (78, 3) or mesh.dtype != F
                or not np.isfinite(mesh).all() or np.max(np.abs(mesh[:, :2])) > 65536
                or np.any(mesh[:, 2] < 0) or np.any(mesh[:, 2] > 64)):
            raise ValueError("invalid pupil surface")
        row[index] = mesh
    return row.tobytes()
