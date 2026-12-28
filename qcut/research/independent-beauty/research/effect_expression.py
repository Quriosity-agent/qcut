"""One temporal face update for surface deformation, cosmetics, irises and eyelids."""
from pathlib import Path
import sys

import numpy as np

from effect_face_worker import managed_face_root, reader, serve, validate_size
from effect_fitting import FittedSurface, VERTICES, fitted_projection, load_basis
from effect_iris import EffectIris, pupil_packet
from effect_mesh import eye_packet


def surface_extras(*, subjects, basis):
    eyes = [{"vertices": subject["eyelids"]} for subject in subjects or []]
    return eye_packet(eyes) + pupil_packet(subjects) + basis


class ExpressionCapture(FittedSurface):
    def __init__(self, *, detect, model):
        super().__init__(detect=detect, model=model)
        self.empty += surface_extras(subjects=None, basis=bytes(48))

    def encode_surface(self, *, subjects, encoded, surface):
        pose = self.state[2]
        projection = fitted_projection(pose=pose, size=subjects[0]["algorithm_size"])
        basis = projection[:, :3].T.astype("<f4").tobytes()
        # Both exports share a sampler. The smaller mesh never indexes the trailing vertices.
        if len(surface) != VERTICES * 16:
            surface = pad_surface(surface=surface)
        return encoded + surface + surface_extras(subjects=subjects, basis=basis)


def pad_surface(*, surface):
    if len(surface) != 1427 * 16:
        raise ValueError("invalid expression surface count")
    padding = np.zeros((VERTICES - 1427, 4), "<f4")
    padding[:, 3] = 1
    return surface + padding.tobytes()


def run(*, arguments, source, sink):
    flags = arguments[3:]
    if (len(flags) != 9 or flags[:2] != ["--managed-frames", "--detail-models"]
            or flags[3:7:2] != ["--effect-models", "--mesh-models"]
            or flags[7] not in ("--expression-models", "--fitting-models")):
        raise ValueError("invalid expression capture")
    width, height = map(int, arguments[:2])
    validate_size(width, height)
    root = Path(arguments[2])
    model = load_basis(folder=flags[8], expression=flags[7] == "--expression-models")
    detect = reader(root=root, width=width, height=height, timeline=True, lumi=True, multi_face=True,
                    model_root=managed_face_root(flags=flags), detail_root=flags[2], mesh_root=flags[6],
                    makeup=True, iris=EffectIris(root=root))
    return serve(source=source, sink=sink, width=width, height=height,
                 detect=ExpressionCapture(detect=detect, model=model), lumi=True, multi_face=True,
                 managed=True, encode=bytes)


if __name__ == "__main__":
    run(arguments=sys.argv[1:], source=sys.stdin.buffer, sink=sys.stdout.buffer)
