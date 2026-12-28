"""Fit the primary surface and track the sprite camera from one landmark update."""
from pathlib import Path
import sys

import numpy as np

from effect_face_worker import (
    capture_camera, managed_face_root, reader, serve, tracked_packets, validate_size,
)
from effect_mesh import crowd_packet
from effect_fitting import FittedSurface, VERTICES, load_basis


class CameraFitting(FittedSurface):
    def __init__(self, *, detect, model, camera, width, height, crowd=False):
        super().__init__(detect=detect, model=model)
        self.camera = camera
        self.cameras = {}
        self.crowd = crowd
        self.surfaces = {}
        self.width = width
        self.height = height
        self.no_surface = bytes(VERTICES * 4 * 4)

    def reset(self):
        super().reset()
        self.cameras.clear()
        self.surfaces.clear()
        self.camera.reset()

    def __call__(self, *, rgba):
        subjects = self.detect(rgba=rgba) or []
        slots = 3 if self.crowd else 1
        self.cameras, pose = tracked_packets(
            subjects=subjects[:slots] if self.crowd else subjects, cameras=self.cameras, camera=self.camera,
            width=self.width, height=self.height, count=slots,
        )
        active = {}
        packets = []
        for subject in subjects[:slots]:
            identifier = subject["identifier"]
            self.state = self.surfaces.get(identifier)
            packets.append(self.fit_subject(subject=subject))
            if self.state is not None:
                active[identifier] = self.state
        self.surfaces = active
        self.state = None
        packets.extend([self.no_surface] * (slots - len(packets)))
        masks = crowd_packet(subjects) if self.crowd else b""
        return pose + b"".join(packets) + masks

    def fit_subject(self, *, subject):
        try:
            with np.errstate(invalid="ignore", over="ignore", divide="ignore"):
                return self.solve(subject=subject)
        except (ValueError, np.linalg.LinAlgError):
            # The animated sprites and surface can lose tracking separately.
            self.state = None
            return self.no_surface


def run(*, arguments, source, sink):
    flags = arguments[3:]
    crowd = flags[9:10] == ["--face-surfaces"]
    if crowd:
        flags = flags[:9] + flags[10:]
    if (len(flags) not in (10, 12) or flags[:2] != ["--managed-frames", "--detail-models"]
            or flags[3:9:2] != ["--effect-models", "--mesh-models", "--fitting-models"]
            or flags[9] != "--face-camera" or len(flags) > 10 and flags[10] != "--camera-library"):
        raise ValueError("invalid fitted camera capture")
    width, height = map(int, arguments[:2])
    validate_size(width, height)
    root = managed_face_root(flags=flags)
    model = load_basis(folder=flags[8])
    camera = capture_camera(flags=flags, root=root, width=width, height=height, scene=None)
    detect = reader(root=Path(arguments[2]), width=width, height=height, timeline=True, lumi=True,
                    multi_face=True, model_root=root, detail_root=flags[2], mesh_root=flags[6])
    capture = CameraFitting(detect=detect, model=model, camera=camera, width=width, height=height, crowd=crowd)
    return serve(source=source, sink=sink, width=width, height=height, detect=capture,
                 lumi=True, multi_face=True, managed=True, encode=bytes)


if __name__ == "__main__":
    run(arguments=sys.argv[1:], source=sys.stdin.buffer, sink=sys.stdout.buffer)
