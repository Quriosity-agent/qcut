"""Lumi detailed tracking with the primary head projected by a vertical camera."""
from pathlib import Path
import sys

from effect_face_worker import (capture_camera, effect_algorithm_size, managed_face_root,
                                reader, serve, validate_size)
from effect_head import HeadSegment
from effect_head_worker import HeadReader


def main():
    import cv2

    cv2.setNumThreads(1)
    w, h, root, *flags = sys.argv[1:]
    width, height = int(w), int(h)
    validate_size(width, height)
    if (len(flags) not in (10, 12) or flags[:2] != ["--managed-frames", "--detail-models"]
            or flags[3:7:2] != ["--effect-models", "--head-models"]
            or flags[7:10] != ["--face-camera", "--scene-camera", "vertical"]
            or (len(flags) == 12 and flags[10] != "--camera-library")):
        raise ValueError("managed detail, face, head and vertical camera required")
    model_root = managed_face_root(flags=flags)
    segment = HeadSegment.load(folder=flags[6])
    camera = capture_camera(flags=flags, root=model_root, width=width, height=height, scene="vertical")
    detect = reader(root=Path(root), width=width, height=height, model_root=model_root,
                    detail_root=flags[2], timeline=True, lumi=True, multi_face=True)
    size = effect_algorithm_size(width=width, height=height, lumi=True, multi_face=True)
    tracker = HeadReader(width=width, height=height, detect=detect, multi_face=True,
                         segment=segment, camera=camera, size=size)
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=width, height=height, detect=tracker,
          managed=True, lumi=True, multi_face=True, encode=lambda response: response)


if __name__ == "__main__":
    main()
