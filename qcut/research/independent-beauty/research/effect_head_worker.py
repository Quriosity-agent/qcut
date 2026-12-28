"""Managed face packet followed by a source-to-mask affine and 128² alpha bytes."""
from pathlib import Path
import sys

import numpy as np

from algorithm_frame import resize_rgba
from effect_face_worker import effect_algorithm_size, managed_face_root, packet, reader, serve, validate_size
from effect_head import EDGE, HeadSegment


class HeadReader:
    def __init__(self, *, width, height, detect, segment):
        self.width, self.height = width, height
        self.size = effect_algorithm_size(width=width, height=height, head_segment=True)
        self.detect = detect
        self.segment = segment

    def reset(self):
        self.detect.reset()
        self.segment.reset()

    def __call__(self, *, rgba):
        frame = rgba if rgba.shape[:2] == self.size[::-1] else resize_rgba(frame=rgba, size=self.size)
        face = self.detect(rgba=frame)
        header = packet(result=face, width=self.width, height=self.height)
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
    if len(flags) != 4 or flags[::2] != ["--effect-models", "--head-models"]:
        raise ValueError("managed face and head model directories required")
    model_root = managed_face_root(flags=flags)
    segment = HeadSegment.load(folder=flags[3])
    detect = reader(root=Path(root), width=width, height=height, model_root=model_root,
                    timeline=True, lumi=True, head_segment=True)
    capture = HeadReader(width=width, height=height, detect=detect, segment=segment)
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=width, height=height,
          detect=capture, managed=True, head_segment=True, encode=lambda response: response)


if __name__ == "__main__":
    main()
