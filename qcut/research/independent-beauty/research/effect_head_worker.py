"""Managed face packet followed by a source-to-mask affine and 128² alpha bytes."""
from pathlib import Path
import sys

import numpy as np

from algorithm_frame import resize_rgba
from effect_face_worker import (capture_camera, effect_algorithm_size, managed_face_root, packet,
                                reader, serve, tracked_packets, validate_size)
from effect_head import EDGE, HeadSegment


class HeadReader:
    def __init__(self, *, width, height, detect, segment, camera=None, size=None, multi_face=False, fill=False):
        self.width, self.height = width, height
        self.size = size or effect_algorithm_size(width=width, height=height, head_segment=True)
        self.detect = detect
        self.segment = segment
        self.camera = camera
        self.multi_face = multi_face
        self.fill = fill
        self.cameras = {}

    def reset(self):
        self.detect.reset()
        self.cameras.clear()
        if self.camera is not None:
            self.camera(points=None)
        self.segment.reset()

    def __call__(self, *, rgba):
        frame = rgba if rgba.shape[:2] == self.size[::-1] else resize_rgba(frame=rgba, size=self.size)
        detected = self.detect(rgba=frame)
        peers = []
        if self.fill:
            from effect_mesh import crowd_packet

            # Paint every mesh, but the cutout uses only slot zero. The empty
            # camera block keeps the following affine in the managed head layout.
            face = detected[0] if detected else None
            header = crowd_packet(detected) + packet(result=face, width=self.width, height=self.height) + bytes(12 * 4)
        elif self.multi_face:
            subjects = detected or []
            self.cameras, header = tracked_packets(subjects=subjects, cameras=self.cameras,
                                                   camera=self.camera, width=self.width,
                                                   height=self.height, count=1)
            face = subjects[0] if subjects else None
            peers = subjects[1:]
        else:
            face = detected
            header = packet(result=face, width=self.width, height=self.height, camera=self.camera)
        if face is None:
            self.segment.reset()
            return header + bytes(6 * 4 + EDGE * EDGE)
        matrix, mask = self.segment.update(frame=frame, points=face["camera_points"],
                                           identifier=face["identifier"], peers=peers)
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
    fill = len(flags) == 8 and flags[4::2] == ["--detail-models", "--mesh-models"]
    if (not fill and len(flags) not in (4, 5, 7)) or flags[:4:2] != ["--effect-models", "--head-models"]:
        raise ValueError("managed face and head model directories required")
    model_root = managed_face_root(flags=flags)
    camera = None
    if not fill and flags[4:]:
        if flags[4] != "--face-camera" or (len(flags) == 7 and flags[5] != "--camera-library"):
            raise ValueError("invalid head camera options")
        camera = capture_camera(flags=flags, root=model_root, width=width, height=height, scene=None)
    segment = HeadSegment.load(folder=flags[3])
    detect = reader(root=Path(root), width=width, height=height, model_root=model_root,
                    timeline=True, lumi=True, head_segment=True, multi_face=fill, lumi_fill=fill,
                    detail_root=flags[5] if fill else None, mesh_root=flags[7] if fill else None)
    capture = HeadReader(width=width, height=height, detect=detect, segment=segment, camera=camera, fill=fill)
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=width, height=height,
          detect=capture, managed=True, head_segment=True, encode=lambda response: response)


if __name__ == "__main__":
    main()
