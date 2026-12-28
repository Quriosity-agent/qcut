"""Managed face packet followed by a source-to-mask affine and 128² alpha bytes."""
from pathlib import Path
import sys

import numpy as np

from algorithm_frame import resize_rgba
from effect_face_worker import capture_camera, effect_algorithm_size, managed_face_root, packet, reader, serve, validate_size
from effect_head import EDGE, HeadSegment


class HeadReader:
    def __init__(self, *, width, height, detect, segment, camera=None, size=None):
        self.width, self.height = width, height
        self.size = size or effect_algorithm_size(width=width, height=height, head_segment=True)
        self.detect = detect
        self.segment = segment
        self.camera = camera

    def reset(self):
        self.detect.reset()
        if self.camera is not None:
            self.camera(points=None)
        self.segment.reset()

    def __call__(self, *, rgba):
        frame = rgba if rgba.shape[:2] == self.size[::-1] else resize_rgba(frame=rgba, size=self.size)
        face = self.detect(rgba=frame)
        header = packet(result=face, width=self.width, height=self.height, camera=self.camera)
        if face is None:
            self.segment.reset()
            return header + bytes(6 * 4 + EDGE * EDGE)
        matrix, mask = self.segment.update(frame=frame, points=face["camera_points"], identifier=face["identifier"])
        # The shader samples in original top-left pixels, even on a compact input frame.
        matrix[:, 0] *= np.float32(self.size[0] / self.width)
        matrix[:, 1] *= np.float32(self.size[1] / self.height)
        return header + matrix.astype("<f4", copy=False).tobytes() + mask.tobytes()


def main():
    import cv2

    cv2.setNumThreads(1)
    root, w, h, *flags = sys.argv[1:]
    width, height = int(w), int(h)
    validate_size(width, height)
    if len(flags) not in (4, 5, 7) or flags[:4:2] != ["--effect-models", "--head-models"]:
        raise ValueError("managed face and head model directories required")
    model_root = managed_face_root(flags=flags)
    camera = None
    if flags[4:]:
        if flags[4] != "--face-camera" or (len(flags) == 7 and flags[5] != "--camera-library"):
            raise ValueError("invalid head camera options")
        camera = capture_camera(flags=flags, root=model_root, width=width, height=height, scene=None)
    segment = HeadSegment.load(folder=flags[3])
    detect = reader(root=Path(root), width=width, height=height, model_root=model_root,
                    timeline=True, lumi=True, head_segment=True)
    capture = HeadReader(width=width, height=height, detect=detect, segment=segment, camera=camera)
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=width, height=height,
          detect=capture, managed=True, head_segment=True, encode=lambda response: response)


if __name__ == "__main__":
    main()
